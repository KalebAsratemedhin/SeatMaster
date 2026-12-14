package ws

import (
	"encoding/json"
	"sync"
	"time"
)

// KindInvitations is sent to a user when their invitations list changed.
const KindInvitations = "invitations"

// UserClient follows live updates addressed to one signed-in user (any tab, any page).
type UserClient struct {
	UserID string
	Send   chan []byte
}

// UserHub fans out "something of yours changed" signals per user. Like EventHub,
// payloads carry no data: clients refetch through the regular endpoints.
type UserHub struct {
	mu      sync.RWMutex
	users   map[string]map[*UserClient]struct{}
	pmu     sync.Mutex
	pending map[pendingKey]bool
}

func NewUserHub() *UserHub {
	return &UserHub{
		users:   make(map[string]map[*UserClient]struct{}),
		pending: make(map[pendingKey]bool),
	}
}

func (h *UserHub) Register(c *UserClient) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.users[c.UserID] == nil {
		h.users[c.UserID] = make(map[*UserClient]struct{})
	}
	h.users[c.UserID][c] = struct{}{}
}

// Unregister removes a client and closes its channel. Safe to call more than once.
func (h *UserHub) Unregister(c *UserClient) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if m, ok := h.users[c.UserID]; ok {
		if _, ok := m[c]; ok {
			delete(m, c)
			close(c.Send)
		}
		if len(m) == 0 {
			delete(h.users, c.UserID)
		}
	}
}

// InvitationsChanged implements services.UserNotifier.
func (h *UserHub) InvitationsChanged(userID string) { h.schedule(userID, KindInvitations) }

// schedule coalesces bursts (e.g. several events updated at once) into one signal per kind.
func (h *UserHub) schedule(userID, kind string) {
	if userID == "" {
		return
	}
	h.mu.RLock()
	_, online := h.users[userID]
	h.mu.RUnlock()
	if !online {
		return
	}
	key := pendingKey{userID, kind}
	h.pmu.Lock()
	if h.pending[key] {
		h.pmu.Unlock()
		return
	}
	h.pending[key] = true
	h.pmu.Unlock()
	time.AfterFunc(coalesceWindow, func() {
		h.pmu.Lock()
		delete(h.pending, key)
		h.pmu.Unlock()
		h.broadcast(userID, kind)
	})
}

func (h *UserHub) broadcast(userID, kind string) {
	payload, _ := json.Marshal(struct {
		Type string `json:"type"`
	}{kind})
	h.mu.RLock()
	defer h.mu.RUnlock()
	for c := range h.users[userID] {
		select {
		case c.Send <- payload:
		default:
		}
	}
}
