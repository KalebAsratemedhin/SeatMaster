package services

// EventNotifier tells connected clients that an event's data changed, so they refetch.
// Implementations must not block: callers are request handlers and background jobs.
type EventNotifier interface {
	// SeatingChanged: tables, seats or seat assignments changed (host and guests).
	SeatingChanged(eventID string)
	// GuestsChanged: invites, replies or invite jobs changed (host only).
	GuestsChanged(eventID string)
	// CommentsChanged: a comment or reply was posted (everyone following the event).
	CommentsChanged(eventID string)
	// ChatThreadsChanged: a guest opened a new conversation with the host (host only).
	ChatThreadsChanged(eventID string)
}

// NoopEventNotifier drops notifications (tests, or when live updates are off).
type NoopEventNotifier struct{}

func (NoopEventNotifier) SeatingChanged(string)     {}
func (NoopEventNotifier) GuestsChanged(string)      {}
func (NoopEventNotifier) CommentsChanged(string)    {}
func (NoopEventNotifier) ChatThreadsChanged(string) {}

// UserNotifier tells one signed-in user that their own data changed, so they refetch.
// Implementations must not block.
type UserNotifier interface {
	// InvitationsChanged: the user was invited somewhere, or an event they're invited to changed.
	InvitationsChanged(userID string)
}

// NoopUserNotifier drops notifications.
type NoopUserNotifier struct{}

func (NoopUserNotifier) InvitationsChanged(string) {}
