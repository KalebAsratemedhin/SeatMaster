package ws

import (
	"encoding/json"
	"sync"
	"time"
)

// Live update kinds sent to event subscribers.
const (
	KindSeating  = "seating"  // everyone following the event
	KindGuests   = "guests"   // event owner only
	KindComments = "comments" // everyone following the event
	KindChat     = "chat"     // event owner only: a guest opened a new conversation
)

// ownerOnly reports whether a kind is only sent to the event's owner.
func ownerOnly(kind string) bool { return kind == KindGuests || kind == KindChat }

// coalesceWindow merges bursts (e.g. a bulk invite job) into one notification per kind.
const coalesceWindow = 300 * time.Millisecond

// EventClient follows live updates for one event.
type EventClient struct {
	EventID string
	IsOwner bool
	Send    chan []byte
}

type pendingKey struct{ eventID, kind string }

// EventHub fans out "something changed" signals per event. Payloads carry no event
// data: clients refetch through the regular, access-checked endpoints.
//
// The hub is in-process, so all API instances must share it (single server today).
type EventHub struct {
	mu      sync.RWMutex
	events  map[string]map[*EventClient]struct{}
	pmu     sync.Mutex
	pending map[pendingKey]bool
}

func NewEventHub() *EventHub {
	return &EventHub{
		events:  make(map[string]map[*EventClient]struct{}),
		pending: make(map[pendingKey]bool),
	}
}

func (h *EventHub) Register(c *EventClient) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.events[c.EventID] == nil {
		h.events[c.EventID] = make(map[*EventClient]struct{})
	}
	h.events[c.EventID][c] = struct{}{}
}

func (h *EventHub) Unregister(c *EventClient) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if m, ok := h.events[c.EventID]; ok {
		if _, ok := m[c]; ok {
			delete(m, c)
			close(c.Send)
		}
		if len(m) == 0 {
			delete(h.events, c.EventID)
		}
	}
}

// SeatingChanged implements services.EventNotifier.
func (h *EventHub) SeatingChanged(eventID string) { h.schedule(eventID, KindSeating) }

// GuestsChanged implements services.EventNotifier.
func (h *EventHub) GuestsChanged(eventID string) { h.schedule(eventID, KindGuests) }

// CommentsChanged implements services.EventNotifier.
func (h *EventHub) CommentsChanged(eventID string) { h.schedule(eventID, KindComments) }

// ChatThreadsChanged implements services.EventNotifier.
func (h *EventHub) ChatThreadsChanged(eventID string) { h.schedule(eventID, KindChat) }

func (h *EventHub) schedule(eventID, kind string) {
	if eventID == "" {
		return
	}
	h.mu.RLock()
	_, watched := h.events[eventID]
	h.mu.RUnlock()
	if !watched {
		return
	}
	key := pendingKey{eventID, kind}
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
		h.broadcast(eventID, kind)
	})
}

func (h *EventHub) broadcast(eventID, kind string) {
	payload, _ := json.Marshal(struct {
		Type    string `json:"type"`
		EventID string `json:"event_id"`
	}{kind, eventID})
	// Hold the read lock while sending so Unregister can't close a channel mid-send;
	// sends never block (full buffers are skipped — the client resyncs on reconnect).
	h.mu.RLock()
	defer h.mu.RUnlock()
	for c := range h.events[eventID] {
		if ownerOnly(kind) && !c.IsOwner {
			continue
		}
		select {
		case c.Send <- payload:
		default:
		}
	}
}
