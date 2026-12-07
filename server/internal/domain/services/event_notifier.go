package services

// EventNotifier tells connected clients that an event's data changed, so they refetch.
// Implementations must not block: callers are request handlers and background jobs.
type EventNotifier interface {
	// SeatingChanged: tables, seats or seat assignments changed (host and guests).
	SeatingChanged(eventID string)
	// GuestsChanged: invites, replies or invite jobs changed (host only).
	GuestsChanged(eventID string)
}

// NoopEventNotifier drops notifications (tests, or when live updates are off).
type NoopEventNotifier struct{}

func (NoopEventNotifier) SeatingChanged(string) {}
func (NoopEventNotifier) GuestsChanged(string)  {}
