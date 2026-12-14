package ws

import (
	"encoding/json"
	"testing"
	"time"
)

func TestEventHubCommentsAndChatAudience(t *testing.T) {
	h := NewEventHub()
	owner := &EventClient{EventID: "e1", IsOwner: true, Send: make(chan []byte, 16)}
	guest := &EventClient{EventID: "e1", Send: make(chan []byte, 16)}
	h.Register(owner)
	h.Register(guest)

	h.CommentsChanged("e1")
	h.ChatThreadsChanged("e1")

	wait := coalesceWindow + 200*time.Millisecond
	if got := drain(owner, wait); len(got) != 2 {
		t.Fatalf("owner: want comments + chat, got %v", got)
	}
	if got := drain(guest, 50*time.Millisecond); len(got) != 1 || got[0] != KindComments {
		t.Fatalf("guest must only get comments, got %v", got)
	}
}

func TestUserHubDeliversOnlyToThatUser(t *testing.T) {
	h := NewUserHub()
	a1 := &UserClient{UserID: "a", Send: make(chan []byte, 16)}
	a2 := &UserClient{UserID: "a", Send: make(chan []byte, 16)} // second tab
	b := &UserClient{UserID: "b", Send: make(chan []byte, 16)}
	for _, c := range []*UserClient{a1, a2, b} {
		h.Register(c)
	}
	for i := 0; i < 20; i++ {
		h.InvitationsChanged("a")
	}
	h.InvitationsChanged("nobody-online")

	read := func(c *UserClient, wait time.Duration) []string {
		var kinds []string
		deadline := time.After(wait)
		for {
			select {
			case msg := <-c.Send:
				var m struct{ Type string }
				_ = json.Unmarshal(msg, &m)
				kinds = append(kinds, m.Type)
			case <-deadline:
				return kinds
			}
		}
	}
	wait := coalesceWindow + 200*time.Millisecond
	for _, c := range []*UserClient{a1, a2} {
		if got := read(c, wait); len(got) != 1 || got[0] != KindInvitations {
			t.Fatalf("each tab of user a wants one invitations signal, got %v", got)
		}
	}
	if got := read(b, 50*time.Millisecond); len(got) != 0 {
		t.Fatalf("user b must get nothing, got %v", got)
	}

	h.Unregister(a1)
	h.Unregister(a1) // double unregister is safe
	h.InvitationsChanged("a")
	time.Sleep(wait)
}

func TestChatHubUnregisterTwiceAndBroadcastAfter(t *testing.T) {
	h := NewHub()
	c := &Client{UserID: "u", ThreadID: "t", Send: make(chan []byte, 4)}
	h.Register(c)
	h.Unregister(c)
	h.Unregister(c) // used to close an already-closed channel
	h.BroadcastToThread("t", []byte(`{}`))
}
