package usecases

import (
	"context"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"time"

	"github.com/KalebAsratemedhin/seatmaster/internal/application/dto"
	"github.com/KalebAsratemedhin/seatmaster/internal/domain/entities"
	"github.com/KalebAsratemedhin/seatmaster/internal/domain/repositories"
	"github.com/KalebAsratemedhin/seatmaster/internal/domain/services"
)

const maxBulkInviteEmails = 500

type EventUseCase struct {
	eventRepo          repositories.EventRepository
	eventInviteRepo    repositories.EventInviteRepository
	eventTableRepo     repositories.EventTableRepository
	eventSeatRepo      repositories.EventSeatRepository
	invitationCardRepo repositories.EventInvitationCardRepository
	inviteJobRepo      repositories.InviteJobRepository
	inviteJobQueue     services.InviteJobQueue
	userRepo           repositories.UserRepository
	mailer             services.Mailer
	notifier           services.EventNotifier
	userNotifier       services.UserNotifier
}

func NewEventUseCase(
	eventRepo repositories.EventRepository,
	eventInviteRepo repositories.EventInviteRepository,
	eventTableRepo repositories.EventTableRepository,
	eventSeatRepo repositories.EventSeatRepository,
	invitationCardRepo repositories.EventInvitationCardRepository,
	inviteJobRepo repositories.InviteJobRepository,
	inviteJobQueue services.InviteJobQueue,
	userRepo repositories.UserRepository,
	mailer services.Mailer,
) *EventUseCase {
	if mailer == nil {
		mailer = noOpMailer{}
	}
	return &EventUseCase{
		eventRepo:          eventRepo,
		eventInviteRepo:    eventInviteRepo,
		eventTableRepo:     eventTableRepo,
		eventSeatRepo:      eventSeatRepo,
		invitationCardRepo: invitationCardRepo,
		inviteJobRepo:      inviteJobRepo,
		inviteJobQueue:     inviteJobQueue,
		userRepo:           userRepo,
		mailer:             mailer,
		notifier:           services.NoopEventNotifier{},
		userNotifier:       services.NoopUserNotifier{},
	}
}

// SetEventNotifier wires live updates (WebSocket hub) after construction.
func (uc *EventUseCase) SetEventNotifier(n services.EventNotifier) {
	if n == nil {
		n = services.NoopEventNotifier{}
	}
	uc.notifier = n
}

// SetUserNotifier wires per-user live updates (invitations list) after construction.
func (uc *EventUseCase) SetUserNotifier(n services.UserNotifier) {
	if n == nil {
		n = services.NoopUserNotifier{}
	}
	uc.userNotifier = n
}

// NotifyInvitees tells every invited guest with an account that their invitations list changed
// (the event, or its invitation card, was edited).
func (uc *EventUseCase) NotifyInvitees(ctx context.Context, eventID string) {
	invites, err := uc.eventInviteRepo.ListByEventID(ctx, eventID)
	if err != nil {
		return
	}
	uc.notifyUsers(ctx, invites)
}

// notifyUsers signals each invite's user. An invite sent before the guest signed up has
// no user id, but their invitations list still shows it (matched by email), so look
// them up by email.
func (uc *EventUseCase) notifyUsers(ctx context.Context, invites []*entities.EventInvite) {
	for _, inv := range invites {
		if inv.UserID != nil {
			uc.userNotifier.InvitationsChanged(*inv.UserID)
			continue
		}
		if inv.Email == "" {
			continue
		}
		if u, err := uc.userRepo.FindByEmail(ctx, inv.Email); err == nil && u != nil {
			uc.userNotifier.InvitationsChanged(u.ID)
		}
	}
}

// SetInviteJobQueue wires the durable queue after construction (River needs the usecase as worker).
func (uc *EventUseCase) SetInviteJobQueue(q services.InviteJobQueue) {
	uc.inviteJobQueue = q
}

type noOpMailer struct{}

func (noOpMailer) SendInviteEmail(ctx context.Context, toEmail, eventName, rsvpURL string) error {
	return nil
}

func (uc *EventUseCase) toEventResponse(event *entities.Event) *dto.EventResponse {
	if event == nil {
		return nil
	}
	return &dto.EventResponse{
		ID:         event.ID,
		OwnerID:    event.OwnerID,
		Name:       event.Name,
		BannerURL:  event.BannerURL,
		Visibility: string(event.Visibility),
		EventType:  string(event.EventType),
		Message:    event.Message,
		EventDate:  event.EventDate.Format("2006-01-02"),
		StartTime:  string(event.StartTime),
		EndTime:    string(event.EndTime),
		Location:   event.Location,
		Latitude:   event.Latitude,
		Longitude:  event.Longitude,
		CreatedAt:  event.CreatedAt.Format(time.RFC3339),
		UpdatedAt:  event.UpdatedAt.Format(time.RFC3339),
	}
}

func (uc *EventUseCase) attachInvitationPreviews(ctx context.Context, events ...*dto.EventResponse) {
	if uc.invitationCardRepo == nil || len(events) == 0 {
		return
	}
	ids := make([]string, 0, len(events))
	for _, e := range events {
		if e != nil && e.ID != "" {
			ids = append(ids, e.ID)
		}
	}
	if len(ids) == 0 {
		return
	}
	urls, err := uc.invitationCardRepo.PreviewURLsByEventIDs(ctx, ids)
	if err != nil || len(urls) == 0 {
		return
	}
	for _, e := range events {
		if e == nil {
			continue
		}
		if u, ok := urls[e.ID]; ok {
			e.InvitationPreviewURL = u
		}
	}
}

// ErrEventDateInPast is returned when an event is created on, or moved to, a day that has passed.
var ErrEventDateInPast = errors.New("event date cannot be in the past")

// isPastEventDate reports whether a calendar date (parsed as UTC midnight) has passed.
// The server can't know the host's time zone, so it allows one day of slack: a date
// counts as past only when it is before yesterday in UTC. The client enforces the exact
// rule in the host's own time zone.
func isPastEventDate(date, now time.Time) bool {
	n := now.UTC()
	yesterday := time.Date(n.Year(), n.Month(), n.Day(), 0, 0, 0, 0, time.UTC).AddDate(0, 0, -1)
	return date.Before(yesterday)
}

func (uc *EventUseCase) CreateEvent(ctx context.Context, ownerID string, req dto.CreateEventRequest) (*dto.EventResponse, error) {
	eventDate, err := time.Parse("2006-01-02", req.EventDate)
	if err != nil {
		return nil, err
	}
	if isPastEventDate(eventDate, time.Now()) {
		return nil, ErrEventDateInPast
	}
	if _, err := time.Parse("15:04:05", req.StartTime); err != nil {
		return nil, err
	}
	if _, err := time.Parse("15:04:05", req.EndTime); err != nil {
		return nil, err
	}

	event := &entities.Event{
		OwnerID:    ownerID,
		Name:       req.Name,
		BannerURL:  req.BannerURL,
		Visibility: entities.Visibility(req.Visibility),
		EventType:  entities.EventType(req.EventType),
		Message:    req.Message,
		EventDate:  eventDate,
		StartTime:  entities.TimeOfDay(req.StartTime),
		EndTime:    entities.TimeOfDay(req.EndTime),
		Location:   req.Location,
		Latitude:   req.Latitude,
		Longitude:  req.Longitude,
		CreatedAt:  time.Now(),
		UpdatedAt:  time.Now(),
	}

	if err := event.Validate(); err != nil {
		return nil, err
	}

	if err := uc.eventRepo.Create(ctx, event); err != nil {
		return nil, err
	}

	resp := uc.toEventResponse(event)
	uc.attachInvitationPreviews(ctx, resp)
	return resp, nil
}

func (uc *EventUseCase) UpdateEvent(ctx context.Context, ownerID string, req dto.UpdateEventRequest) (*dto.EventResponse, error) {
	event, err := uc.eventRepo.FindByID(ctx, req.ID)
	if err != nil {
		return nil, err
	}
	if event.OwnerID != ownerID {
		return nil, errors.New("you are not the owner of this event")
	}

	eventDate, err := time.Parse("2006-01-02", req.EventDate)
	if err != nil {
		return nil, err
	}
	// A past event can still be edited, but its date can't be moved into the past.
	if req.EventDate != event.EventDate.Format("2006-01-02") && isPastEventDate(eventDate, time.Now()) {
		return nil, ErrEventDateInPast
	}
	if _, err := time.Parse("15:04:05", req.StartTime); err != nil {
		return nil, err
	}
	if _, err := time.Parse("15:04:05", req.EndTime); err != nil {
		return nil, err
	}

	event.Name = req.Name
	event.BannerURL = req.BannerURL
	event.Visibility = entities.Visibility(req.Visibility)
	event.EventType = entities.EventType(req.EventType)
	event.Message = req.Message
	event.EventDate = eventDate
	event.StartTime = entities.TimeOfDay(req.StartTime)
	event.EndTime = entities.TimeOfDay(req.EndTime)
	event.Location = req.Location
	event.Latitude = req.Latitude
	event.Longitude = req.Longitude
	event.UpdatedAt = time.Now()

	if err := event.Validate(); err != nil {
		return nil, err
	}

	if err := uc.eventRepo.Update(ctx, event); err != nil {
		return nil, err
	}
	// Guests' invitation cards show the name, date and place.
	uc.NotifyInvitees(ctx, event.ID)

	resp := uc.toEventResponse(event)
	uc.attachInvitationPreviews(ctx, resp)
	return resp, nil
}

func (uc *EventUseCase) DeleteEvent(ctx context.Context, id string, ownerID string) error {
	event, err := uc.eventRepo.FindByID(ctx, id)
	if err != nil {
		return err
	}
	if event.OwnerID != ownerID {
		return errors.New("you are not the owner of this event")
	}
	// Read the invites before they're deleted with the event.
	invites, _ := uc.eventInviteRepo.ListByEventID(ctx, event.ID)
	if err := uc.eventRepo.Delete(ctx, event); err != nil {
		return err
	}
	uc.notifyUsers(ctx, invites)
	return nil
}

func (uc *EventUseCase) GetEvent(ctx context.Context, id string, callerID string) (*dto.EventResponse, error) {
	event, err := uc.eventRepo.FindByID(ctx, id)
	if err != nil {
		return nil, err
	}
	if event.Visibility == entities.VisibilityPrivate {
		if callerID == "" {
			return nil, errors.New("forbidden: event is private")
		}
		if event.OwnerID != callerID {
			invited, err := uc.eventInviteRepo.ExistsByEventAndUser(ctx, id, callerID)
			if err != nil || !invited {
				return nil, errors.New("forbidden: you do not have access to this event")
			}
		}
	}
	resp := uc.toEventResponse(event)
	uc.attachInvitationPreviews(ctx, resp)
	return resp, nil
}

func (uc *EventUseCase) GetEvents(ctx context.Context, ownerID string) ([]*dto.EventResponse, error) {
	events, err := uc.eventRepo.FindByOwnerID(ctx, ownerID)
	if err != nil {
		return nil, err
	}
	out := make([]*dto.EventResponse, len(events))
	for i := range events {
		out[i] = uc.toEventResponse(events[i])
	}
	uc.attachInvitationPreviews(ctx, out...)
	return out, nil
}

func (uc *EventUseCase) GetEventsPaginated(ctx context.Context, ownerID string, limit, offset int) (*dto.PaginatedEventsResponse, error) {
	if limit <= 0 {
		limit = 20
	}
	if offset < 0 {
		offset = 0
	}
	events, total, err := uc.eventRepo.FindByOwnerIDPaginated(ctx, ownerID, limit, offset)
	if err != nil {
		return nil, err
	}
	out := make([]*dto.EventResponse, len(events))
	for i := range events {
		out[i] = uc.toEventResponse(events[i])
	}
	uc.attachInvitationPreviews(ctx, out...)
	return &dto.PaginatedEventsResponse{Items: out, Total: total}, nil
}

func (uc *EventUseCase) GetInvitationEvents(ctx context.Context, userID string) ([]*dto.EventResponse, error) {
	events, err := uc.eventRepo.FindByUserID(ctx, userID)
	if err != nil {
		return nil, err
	}
	out := make([]*dto.EventResponse, len(events))
	for i := range events {
		out[i] = uc.toEventResponse(events[i])
	}
	uc.attachInvitationPreviews(ctx, out...)
	return out, nil
}

// GetMyInvitations returns events the user is invited to (by user_id or by email when invite has no account yet).
func (uc *EventUseCase) GetMyInvitations(ctx context.Context, userID string) ([]*dto.InvitationWithEventResponse, error) {
	user, err := uc.userRepo.FindByID(ctx, userID)
	if err != nil {
		return nil, err
	}
	invites, err := uc.eventInviteRepo.ListByUserIDOrEmail(ctx, userID, user.Email)
	if err != nil {
		return nil, err
	}
	return uc.invitesToInvitationResponses(ctx, invites), nil
}

// GetMyInvitationsPaginated returns paginated invitations for the user (by user_id or email).
func (uc *EventUseCase) GetMyInvitationsPaginated(ctx context.Context, userID string, limit, offset int) (*dto.PaginatedInvitationsResponse, error) {
	user, err := uc.userRepo.FindByID(ctx, userID)
	if err != nil {
		return nil, err
	}
	if limit <= 0 {
		limit = 20
	}
	if offset < 0 {
		offset = 0
	}
	invites, total, err := uc.eventInviteRepo.ListByUserIDOrEmailPaginated(ctx, userID, user.Email, limit, offset)
	if err != nil {
		return nil, err
	}
	items := uc.invitesToInvitationResponses(ctx, invites)
	return &dto.PaginatedInvitationsResponse{Items: items, Total: total}, nil
}

func (uc *EventUseCase) invitesToInvitationResponses(ctx context.Context, invites []*entities.EventInvite) []*dto.InvitationWithEventResponse {
	out := make([]*dto.InvitationWithEventResponse, 0, len(invites))
	eventResps := make([]*dto.EventResponse, 0, len(invites))
	for _, inv := range invites {
		event, err := uc.eventRepo.FindByID(ctx, inv.EventID)
		if err != nil {
			continue
		}
		er := uc.toEventResponse(event)
		eventResps = append(eventResps, er)
		out = append(out, &dto.InvitationWithEventResponse{
			Event:  *er,
			Invite: *uc.toEventInviteResponse(inv),
		})
	}
	uc.attachInvitationPreviews(ctx, eventResps...)
	for i := range out {
		if i < len(eventResps) && eventResps[i] != nil {
			out[i].Event = *eventResps[i]
		}
	}
	return out
}

// RespondToInvite updates the current user's RSVP status for an event (confirmed or declined). Optionally assigns seat(s) when confirming (guest_seat_id for plus-one).
// For public events, if the user has no invite yet, one is created so they can RSVP.
func (uc *EventUseCase) RespondToInvite(ctx context.Context, userID string, eventID string, status string, seatID *string, guestSeatID *string) (*dto.EventInviteResponse, error) {
	if status != "confirmed" && status != "declined" {
		return nil, errors.New("status must be confirmed or declined")
	}
	event, err := uc.eventRepo.FindByID(ctx, eventID)
	if err != nil {
		return nil, errors.New("event not found")
	}
	now := time.Now().UTC()
	today := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC)
	eventDay := time.Date(event.EventDate.Year(), event.EventDate.Month(), event.EventDate.Day(), 0, 0, 0, 0, time.UTC)
	if eventDay.Before(today) {
		return nil, errors.New("cannot RSVP for an event that has already passed")
	}
	invite, err := uc.eventInviteRepo.FindByEventAndUser(ctx, eventID, userID)
	if err != nil {
		user, errUser := uc.userRepo.FindByID(ctx, userID)
		if errUser != nil {
			return nil, errors.New("user not found")
		}
		inviteByEmail, errEmail := uc.eventInviteRepo.FindByEventAndEmail(ctx, eventID, user.Email)
		if errEmail == nil && inviteByEmail != nil {
			invite = inviteByEmail
			if invite.UserID == nil {
				invite.UserID = &userID
				_ = uc.eventInviteRepo.Update(ctx, invite)
			}
			// fall through to update status/seat
		} else {
			if event.Visibility != entities.VisibilityPublic {
				return nil, errors.New("invitation not found")
			}
			invite = &entities.EventInvite{
				EventID:   eventID,
				UserID:    &userID,
				Email:     user.Email,
				Status:    status,
				CreatedAt: time.Now(),
				UpdatedAt: time.Now(),
			}
			if seatID != nil && *seatID != "" {
				seat, errSeat := uc.eventSeatRepo.FindByID(ctx, *seatID)
				if errSeat == nil {
					table, _ := uc.eventTableRepo.FindByID(ctx, seat.EventTableID)
					if table != nil && table.EventID == eventID {
						invite.SeatID = seatID
					}
				}
			}
			if guestSeatID != nil && *guestSeatID != "" {
				seat, errSeat := uc.eventSeatRepo.FindByID(ctx, *guestSeatID)
				if errSeat == nil {
					table, _ := uc.eventTableRepo.FindByID(ctx, seat.EventTableID)
					if table != nil && table.EventID == eventID {
						invite.GuestSeatID = guestSeatID
					}
				}
			}
			if err := uc.ensureSeatsFree(ctx, eventID, "", invite.SeatID, invite.GuestSeatID); err != nil {
				return nil, err
			}
			if errCreate := uc.eventInviteRepo.Create(ctx, invite); errCreate != nil {
				return nil, errCreate
			}
			uc.notifier.SeatingChanged(eventID)
			uc.notifier.GuestsChanged(eventID)
			return uc.toEventInviteResponse(invite), nil
		}
	}
	invite.Status = status
	if status == "declined" {
		invite.SeatID = nil
		invite.GuestSeatID = nil
	} else {
		if seatID != nil && *seatID != "" {
			seat, err := uc.eventSeatRepo.FindByID(ctx, *seatID)
			if err != nil {
				return nil, errors.New("seat not found")
			}
			table, err := uc.eventTableRepo.FindByID(ctx, seat.EventTableID)
			if err != nil || table.EventID != eventID {
				return nil, errors.New("seat does not belong to this event")
			}
			invite.SeatID = seatID
		}
		if guestSeatID != nil && *guestSeatID != "" {
			seat, err := uc.eventSeatRepo.FindByID(ctx, *guestSeatID)
			if err != nil {
				return nil, errors.New("guest seat not found")
			}
			table, err := uc.eventTableRepo.FindByID(ctx, seat.EventTableID)
			if err != nil || table.EventID != eventID {
				return nil, errors.New("guest seat does not belong to this event")
			}
			if seatID != nil && guestSeatID != nil && *guestSeatID == *seatID {
				return nil, errors.New("primary and guest seat must be different")
			}
			invite.GuestSeatID = guestSeatID
		} else {
			invite.GuestSeatID = nil
		}
	}
	if err := uc.ensureSeatsFree(ctx, eventID, invite.ID, invite.SeatID, invite.GuestSeatID); err != nil {
		return nil, err
	}
	invite.UpdatedAt = time.Now()
	if err := uc.eventInviteRepo.Update(ctx, invite); err != nil {
		return nil, err
	}
	uc.notifier.SeatingChanged(eventID)
	uc.notifier.GuestsChanged(eventID)
	// The guest's other tabs and devices show this reply on their invitations list.
	uc.userNotifier.InvitationsChanged(userID)
	return uc.toEventInviteResponse(invite), nil
}

// ErrSeatTaken is returned when a guest picks a seat another invite already holds.
var ErrSeatTaken = errors.New("that seat was just taken by another guest, please pick another")

// ensureSeatsFree rejects seats already held by a different invite of the event.
func (uc *EventUseCase) ensureSeatsFree(ctx context.Context, eventID, inviteID string, seatIDs ...*string) error {
	wanted := map[string]bool{}
	for _, id := range seatIDs {
		if id != nil && *id != "" {
			wanted[*id] = true
		}
	}
	if len(wanted) == 0 {
		return nil
	}
	invites, err := uc.eventInviteRepo.ListByEventID(ctx, eventID)
	if err != nil {
		return err
	}
	for _, other := range invites {
		if other.ID == inviteID {
			continue
		}
		for _, held := range []*string{other.SeatID, other.GuestSeatID} {
			if held != nil && wanted[*held] {
				return ErrSeatTaken
			}
		}
	}
	return nil
}

func (uc *EventUseCase) toEventInviteResponse(inv *entities.EventInvite) *dto.EventInviteResponse {
	var userID string
	if inv.UserID != nil {
		userID = *inv.UserID
	}
	return &dto.EventInviteResponse{
		ID:          inv.ID,
		EventID:     inv.EventID,
		UserID:      userID,
		Email:       inv.Email,
		Status:      inv.Status,
		SeatID:      inv.SeatID,
		GuestSeatID: inv.GuestSeatID,
		CreatedAt:   inv.CreatedAt.Format(time.RFC3339),
	}
}

// GetTicketData returns ticket data for a confirmed guest (for QR ticket download).
func (uc *EventUseCase) GetTicketData(ctx context.Context, eventID, userID string) (*dto.TicketResponse, error) {
	event, err := uc.eventRepo.FindByID(ctx, eventID)
	if err != nil {
		return nil, errors.New("event not found")
	}
	user, err := uc.userRepo.FindByID(ctx, userID)
	if err != nil {
		return nil, errors.New("user not found")
	}
	invite, err := uc.eventInviteRepo.FindByEventAndUser(ctx, eventID, userID)
	if err != nil {
		invite, err = uc.eventInviteRepo.FindByEventAndEmail(ctx, eventID, user.Email)
		if err != nil || invite == nil {
			return nil, errors.New("you are not invited to this event")
		}
	}
	if invite.Status != "confirmed" {
		return nil, errors.New("ticket is only available after you confirm your RSVP")
	}
	guestName := strings.TrimSpace(user.FirstName + " " + user.LastName)
	if guestName == "" {
		guestName = user.Email
	}
	startTime := string(event.StartTime)
	endTime := string(event.EndTime)
	if len(startTime) >= 5 {
		startTime = startTime[:5]
	}
	if len(endTime) >= 5 {
		endTime = endTime[:5]
	}
	return &dto.TicketResponse{
		TicketID:       invite.ID,
		GuestName:      guestName,
		EventName:      event.Name,
		EventDate:      event.EventDate.Format("2006-01-02"),
		StartTime:      startTime,
		EndTime:        endTime,
		Location:       event.Location,
		SeatLabel:      uc.resolveSeatLabel(ctx, invite.SeatID),
		GuestSeatLabel: uc.resolveSeatLabel(ctx, invite.GuestSeatID),
	}, nil
}

// resolveSeatLabel returns "{table.name} · Seat {seat.label}" or nil if missing.
func (uc *EventUseCase) resolveSeatLabel(ctx context.Context, seatID *string) *string {
	if seatID == nil || *seatID == "" {
		return nil
	}
	seat, err := uc.eventSeatRepo.FindByID(ctx, *seatID)
	if err != nil || seat == nil {
		return nil
	}
	table, err := uc.eventTableRepo.FindByID(ctx, seat.EventTableID)
	if err != nil || table == nil {
		return nil
	}
	label := fmt.Sprintf("%s · Seat %s", table.Name, seat.Label)
	return &label
}

// ListPublicEvents returns public events for discovery (no auth). search is optional; limit/offset for pagination.
func (uc *EventUseCase) ListPublicEvents(ctx context.Context, search string, limit, offset int) ([]*dto.EventResponse, error) {
	if limit <= 0 {
		limit = 20
	}
	if offset < 0 {
		offset = 0
	}
	events, err := uc.eventRepo.ListPublic(ctx, search, limit, offset)
	if err != nil {
		return nil, err
	}
	out := make([]*dto.EventResponse, len(events))
	for i := range events {
		out[i] = uc.toEventResponse(events[i])
	}
	uc.attachInvitationPreviews(ctx, out...)
	return out, nil
}

var (
	errInviteAlreadyExists = errors.New("this email is already invited to this event")
	errInviteEmailRequired = errors.New("email is required")
	errInviteInvalidEmail  = errors.New("invalid email")
)

// InviteUserToEvent invites a guest (by email) to an event. Email may belong to an existing user or not; if not, they receive the invite by email and can RSVP after signing up.
func (uc *EventUseCase) InviteUserToEvent(ctx context.Context, ownerID, eventID string, email string) (*dto.EventInviteResponse, error) {
	event, err := uc.eventRepo.FindByID(ctx, eventID)
	if err != nil {
		return nil, err
	}
	if event.OwnerID != ownerID {
		return nil, errors.New("you are not the owner of this event")
	}
	invite, err := uc.createInviteAndSendEmail(ctx, event, email)
	if err != nil {
		return nil, err
	}
	return uc.toEventInviteResponse(invite), nil
}

func (uc *EventUseCase) createInviteAndSendEmail(ctx context.Context, event *entities.Event, email string) (*entities.EventInvite, error) {
	email = strings.TrimSpace(strings.ToLower(email))
	if email == "" {
		return nil, errInviteEmailRequired
	}
	if !isValidInviteEmail(email) {
		return nil, errInviteInvalidEmail
	}

	existsByEmail, err := uc.eventInviteRepo.ExistsByEventAndEmail(ctx, event.ID, email)
	if err != nil {
		return nil, err
	}
	if existsByEmail {
		return nil, errInviteAlreadyExists
	}

	var invite *entities.EventInvite
	user, err := uc.userRepo.FindByEmail(ctx, email)
	if err == nil {
		existsByUser, _ := uc.eventInviteRepo.ExistsByEventAndUser(ctx, event.ID, user.ID)
		if existsByUser {
			return nil, errInviteAlreadyExists
		}
		invite = &entities.EventInvite{
			EventID:   event.ID,
			UserID:    &user.ID,
			Email:     user.Email,
			Status:    "pending",
			CreatedAt: time.Now(),
			UpdatedAt: time.Now(),
		}
	} else {
		invite = &entities.EventInvite{
			EventID:   event.ID,
			UserID:    nil,
			Email:     email,
			Status:    "pending",
			CreatedAt: time.Now(),
			UpdatedAt: time.Now(),
		}
	}
	if err := invite.Validate(); err != nil {
		return nil, err
	}
	if err := uc.eventInviteRepo.Create(ctx, invite); err != nil {
		return nil, err
	}

	uc.notifier.GuestsChanged(event.ID)
	if invite.UserID != nil {
		uc.userNotifier.InvitationsChanged(*invite.UserID)
	}

	invitePath := fmt.Sprintf("/invite/%s", event.ID)
	_ = uc.mailer.SendInviteEmail(ctx, invite.Email, event.Name, invitePath)
	return invite, nil
}

func isValidInviteEmail(email string) bool {
	if len(email) < 3 || len(email) > 254 {
		return false
	}
	at := strings.LastIndex(email, "@")
	if at < 1 || at == len(email)-1 {
		return false
	}
	dot := strings.LastIndex(email[at+1:], ".")
	return dot > 0
}

// ListEventInvites returns invites for an event. Only the event owner can list.
func (uc *EventUseCase) ListEventInvites(ctx context.Context, ownerID, eventID string) ([]*dto.EventInviteResponse, error) {
	event, err := uc.eventRepo.FindByID(ctx, eventID)
	if err != nil {
		return nil, err
	}
	if event.OwnerID != ownerID {
		return nil, errors.New("you are not the owner of this event")
	}
	invites, err := uc.eventInviteRepo.ListByEventID(ctx, eventID)
	if err != nil {
		return nil, err
	}
	out := make([]*dto.EventInviteResponse, len(invites))
	for i := range invites {
		out[i] = uc.toEventInviteResponse(invites[i])
	}
	return out, nil
}

// ListEventInvitesPaginated returns paginated invites for an event. Only the event owner can list.
func (uc *EventUseCase) ListEventInvitesPaginated(ctx context.Context, ownerID, eventID string, limit, offset int) (*dto.PaginatedInvitesResponse, error) {
	event, err := uc.eventRepo.FindByID(ctx, eventID)
	if err != nil {
		return nil, err
	}
	if event.OwnerID != ownerID {
		return nil, errors.New("you are not the owner of this event")
	}
	if limit <= 0 {
		limit = 20
	}
	if offset < 0 {
		offset = 0
	}
	invites, total, err := uc.eventInviteRepo.ListByEventIDPaginated(ctx, eventID, limit, offset)
	if err != nil {
		return nil, err
	}
	out := make([]*dto.EventInviteResponse, len(invites))
	for i := range invites {
		out[i] = uc.toEventInviteResponse(invites[i])
	}
	return &dto.PaginatedInvitesResponse{Items: out, Total: total}, nil
}

// CreateEventTable creates a table and capacity seats for an event. Owner only.
func (uc *EventUseCase) CreateEventTable(ctx context.Context, ownerID, eventID string, req dto.CreateEventTableRequest) (*dto.EventTableResponse, error) {
	event, err := uc.eventRepo.FindByID(ctx, eventID)
	if err != nil {
		return nil, err
	}
	if event.OwnerID != ownerID {
		return nil, errors.New("you are not the owner of this event")
	}
	shape := req.Shape
	if shape != "rectangular" && shape != "grid" {
		shape = "round"
	}
	capacity := req.Capacity
	var tableRows, tableCols *int
	if shape == "grid" {
		if req.Rows == nil || req.Columns == nil || *req.Rows < 1 || *req.Columns < 1 {
			return nil, errors.New("rows and columns are required for sitting area (min 1 each)")
		}
		if *req.Rows > 100 || *req.Columns > 100 {
			return nil, errors.New("rows and columns must be at most 100 each")
		}
		capacity = *req.Rows * *req.Columns
		tableRows = req.Rows
		tableCols = req.Columns
	} else {
		if req.Capacity < 1 || req.Capacity > 50 {
			return nil, errors.New("capacity must be between 1 and 50")
		}
		capacity = req.Capacity
	}
	tables, _ := uc.eventTableRepo.ListByEventID(ctx, eventID)
	displayOrder := len(tables)
	var tableNumber, sittingAreaNumber int
	for _, tbl := range tables {
		if tbl.Shape == "grid" {
			sittingAreaNumber++
		} else {
			tableNumber++
		}
	}
	var name string
	if shape == "grid" {
		name = "Sitting area " + strconv.Itoa(sittingAreaNumber+1)
	} else {
		name = "Table " + strconv.Itoa(tableNumber+1)
	}
	// Default position: stagger new tables/sitting areas on the floor
	posX := 20.0 + float64(displayOrder%4)*22.0
	posY := 25.0 + float64(displayOrder/4)*25.0
	t := &entities.EventTable{
		EventID:      eventID,
		Name:         name,
		Shape:        shape,
		TableRows:    tableRows,
		TableColumns: tableCols,
		Capacity:     capacity,
		DisplayOrder: displayOrder,
		PositionX:    posX,
		PositionY:    posY,
		CreatedAt:    time.Now(),
		UpdatedAt:    time.Now(),
	}
	if err := uc.eventTableRepo.Create(ctx, t); err != nil {
		return nil, err
	}
	seats := make([]*entities.EventSeat, capacity)
	for i := 0; i < capacity; i++ {
		seats[i] = &entities.EventSeat{
			EventTableID: t.ID,
			Label:        strconv.Itoa(i + 1),
			DisplayOrder: i,
			CreatedAt:    time.Now(),
			UpdatedAt:    time.Now(),
		}
	}
	if err := uc.eventSeatRepo.CreateBulk(ctx, seats); err != nil {
		_ = uc.eventTableRepo.Delete(ctx, t)
		return nil, err
	}
	uc.notifier.SeatingChanged(eventID)
	return uc.buildEventTableResponse(ctx, t, seats, nil), nil
}

// ListEventSeating returns tables with seats and which invite (if any) is assigned to each seat. Caller must be owner or invited guest.
func (uc *EventUseCase) ListEventSeating(ctx context.Context, eventID string, callerID string) ([]*dto.EventTableResponse, error) {
	event, err := uc.eventRepo.FindByID(ctx, eventID)
	if err != nil {
		return nil, err
	}
	canAccess := event.OwnerID == callerID || event.Visibility == entities.VisibilityPublic
	if !canAccess && callerID != "" {
		invited, _ := uc.eventInviteRepo.ExistsByEventAndUser(ctx, eventID, callerID)
		canAccess = invited
	}
	if !canAccess {
		return nil, errors.New("forbidden: you do not have access to this event")
	}
	tables, err := uc.eventTableRepo.ListByEventID(ctx, eventID)
	if err != nil {
		return nil, err
	}
	invites, _ := uc.eventInviteRepo.ListByEventID(ctx, eventID)
	seatToInvite := make(map[string]string)
	for _, inv := range invites {
		if inv.SeatID != nil {
			seatToInvite[*inv.SeatID] = inv.ID
		}
		if inv.GuestSeatID != nil {
			seatToInvite[*inv.GuestSeatID] = inv.ID
		}
	}
	out := make([]*dto.EventTableResponse, 0, len(tables))
	for _, t := range tables {
		seats, _ := uc.eventSeatRepo.ListByEventTableID(ctx, t.ID)
		out = append(out, uc.buildEventTableResponse(ctx, t, seats, seatToInvite))
	}
	return out, nil
}

func (uc *EventUseCase) buildEventTableResponse(ctx context.Context, t *entities.EventTable, seats []*entities.EventSeat, seatToInvite map[string]string) *dto.EventTableResponse {
	if seatToInvite == nil {
		seatToInvite = make(map[string]string)
	}
	seatResp := make([]*dto.EventSeatResponse, len(seats))
	for i := range seats {
		var inviteID *string
		if id, ok := seatToInvite[seats[i].ID]; ok {
			inviteID = &id
		}
		seatResp[i] = &dto.EventSeatResponse{
			ID:           seats[i].ID,
			EventTableID: seats[i].EventTableID,
			Label:        seats[i].Label,
			DisplayOrder: seats[i].DisplayOrder,
			InviteID:     inviteID,
		}
	}
	shape := t.Shape
	if shape != "rectangular" && shape != "grid" {
		shape = "round"
	}
	return &dto.EventTableResponse{
		ID:           t.ID,
		EventID:      t.EventID,
		Name:         t.Name,
		Shape:        shape,
		Rows:         t.TableRows,
		Columns:      t.TableColumns,
		Capacity:     t.Capacity,
		DisplayOrder: t.DisplayOrder,
		PositionX:    t.PositionX,
		PositionY:    t.PositionY,
		Seats:        seatResp,
	}
}

// UpdateEventTable updates a table. Owner only. Changing capacity does not add/remove seats (future enhancement).
func (uc *EventUseCase) UpdateEventTable(ctx context.Context, ownerID, eventID, tableID string, req dto.UpdateEventTableRequest) (*dto.EventTableResponse, error) {
	event, err := uc.eventRepo.FindByID(ctx, eventID)
	if err != nil {
		return nil, err
	}
	if event.OwnerID != ownerID {
		return nil, errors.New("you are not the owner of this event")
	}
	t, err := uc.eventTableRepo.FindByID(ctx, tableID)
	if err != nil {
		return nil, err
	}
	if t.EventID != eventID {
		return nil, errors.New("table does not belong to this event")
	}
	if req.Shape == "rectangular" || req.Shape == "round" || req.Shape == "grid" {
		t.Shape = req.Shape
		if req.Shape == "grid" && req.Rows != nil && req.Columns != nil && *req.Rows > 0 && *req.Columns > 0 {
			cap := *req.Rows * *req.Columns
			if cap <= 50 {
				t.TableRows = req.Rows
				t.TableColumns = req.Columns
				t.Capacity = cap
			}
		}
	}
	if req.Capacity > 0 && t.Shape != "grid" {
		t.Capacity = req.Capacity
	}
	if req.PositionX != nil {
		x := *req.PositionX
		if x < 0 {
			x = 0
		}
		if x > 100 {
			x = 100
		}
		t.PositionX = x
	}
	if req.PositionY != nil {
		y := *req.PositionY
		if y < 0 {
			y = 0
		}
		if y > 100 {
			y = 100
		}
		t.PositionY = y
	}
	if req.DisplayOrder >= 0 {
		t.DisplayOrder = req.DisplayOrder
	}
	t.UpdatedAt = time.Now()
	if err := uc.eventTableRepo.Update(ctx, t); err != nil {
		return nil, err
	}
	seats, _ := uc.eventSeatRepo.ListByEventTableID(ctx, t.ID)
	invites, _ := uc.eventInviteRepo.ListByEventID(ctx, eventID)
	seatToInvite := make(map[string]string)
	for _, inv := range invites {
		if inv.SeatID != nil {
			seatToInvite[*inv.SeatID] = inv.ID
		}
		if inv.GuestSeatID != nil {
			seatToInvite[*inv.GuestSeatID] = inv.ID
		}
	}
	uc.notifier.SeatingChanged(eventID)
	return uc.buildEventTableResponse(ctx, t, seats, seatToInvite), nil
}

// ReorderEventTables updates display_order of tables to match the given order. Owner only.
func (uc *EventUseCase) ReorderEventTables(ctx context.Context, ownerID, eventID string, orderedTableIDs []string) error {
	event, err := uc.eventRepo.FindByID(ctx, eventID)
	if err != nil {
		return err
	}
	if event.OwnerID != ownerID {
		return errors.New("you are not the owner of this event")
	}
	tables, err := uc.eventTableRepo.ListByEventID(ctx, eventID)
	if err != nil {
		return err
	}
	if len(orderedTableIDs) != len(tables) {
		return errors.New("table order must include all tables exactly once")
	}
	idToTable := make(map[string]*entities.EventTable)
	for _, t := range tables {
		idToTable[t.ID] = t
	}
	for i, id := range orderedTableIDs {
		t, ok := idToTable[id]
		if !ok {
			return errors.New("invalid table id in order")
		}
		t.DisplayOrder = i
		t.UpdatedAt = time.Now()
		if err := uc.eventTableRepo.Update(ctx, t); err != nil {
			return err
		}
	}
	uc.notifier.SeatingChanged(eventID)
	return nil
}

// DeleteEventTable deletes a table and its seats. Owner only.
func (uc *EventUseCase) DeleteEventTable(ctx context.Context, ownerID, eventID, tableID string) error {
	event, err := uc.eventRepo.FindByID(ctx, eventID)
	if err != nil {
		return err
	}
	if event.OwnerID != ownerID {
		return errors.New("you are not the owner of this event")
	}
	t, err := uc.eventTableRepo.FindByID(ctx, tableID)
	if err != nil {
		return err
	}
	if t.EventID != eventID {
		return errors.New("table does not belong to this event")
	}
	_ = uc.eventSeatRepo.DeleteByTableID(ctx, tableID)
	if err := uc.eventTableRepo.Delete(ctx, t); err != nil {
		return err
	}
	// Seat assignments on this table are gone, which also changes the guest list.
	uc.notifier.SeatingChanged(eventID)
	uc.notifier.GuestsChanged(eventID)
	return nil
}

// LiveAccess reports whether userID (may be empty) may follow live updates for an event,
// using the same rule as ListEventSeating, and whether they are the owner.
func (uc *EventUseCase) LiveAccess(ctx context.Context, eventID, userID string) (canView bool, isOwner bool, err error) {
	event, err := uc.eventRepo.FindByID(ctx, eventID)
	if err != nil || event == nil {
		return false, false, err
	}
	if userID != "" && event.OwnerID == userID {
		return true, true, nil
	}
	if event.Visibility == entities.VisibilityPublic {
		return true, false, nil
	}
	if userID == "" {
		return false, false, nil
	}
	invited, err := uc.eventInviteRepo.ExistsByEventAndUser(ctx, eventID, userID)
	return invited, false, err
}