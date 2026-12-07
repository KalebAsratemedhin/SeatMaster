package ws

import (
	"encoding/json"
	"testing"
	"time"
)

func drain(c *EventClient, wait time.Duration) []string {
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

func TestEventHubAudienceAndCoalescing(t *testing.T) {
	h := NewEventHub()
	owner := &EventClient{EventID: "e1", IsOwner: true, Send: make(chan []byte, 16)}
	guest := &EventClient{EventID: "e1", Send: make(chan []byte, 16)}
	other := &EventClient{EventID: "e2", IsOwner: true, Send: make(chan []byte, 16)}
	for _, c := range []*EventClient{owner, guest, other} {
		h.Register(c)
	}

	// A burst (e.g. a bulk invite job) collapses into one signal per kind.
	for i := 0; i < 50; i++ {
		h.GuestsChanged("e1")
		h.SeatingChanged("e1")
	}

	wait := coalesceWindow + 200*time.Millisecond
	if got := drain(owner, wait); len(got) != 2 {
		t.Fatalf("owner: want 1 seating + 1 guests, got %v", got)
	}
	if got := drain(guest, 50*time.Millisecond); len(got) != 1 || got[0] != KindSeating {
		t.Fatalf("guest must only get seating, got %v", got)
	}
	if got := drain(other, 50*time.Millisecond); len(got) != 0 {
		t.Fatalf("other event must get nothing, got %v", got)
	}

	// Unregistering twice is safe, and later signals don't panic on closed channels.
	h.Unregister(guest)
	h.Unregister(guest)
	h.SeatingChanged("e1")
	if got := drain(owner, wait); len(got) != 1 {
		t.Fatalf("owner after guest left: want 1, got %v", got)
	}
}
