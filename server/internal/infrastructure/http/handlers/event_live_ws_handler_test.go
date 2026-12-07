package handlers

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/KalebAsratemedhin/seatmaster/internal/application/usecases"
	"github.com/KalebAsratemedhin/seatmaster/internal/domain/entities"
	"github.com/KalebAsratemedhin/seatmaster/internal/domain/repositories"
	"github.com/KalebAsratemedhin/seatmaster/internal/infrastructure/http/ws"
	"github.com/KalebAsratemedhin/seatmaster/internal/infrastructure/security"
	"github.com/gorilla/mux"
	"github.com/gorilla/websocket"
)

// liveFakeInviteRepo implements only what LiveAccess needs; other methods panic if called.
type liveFakeInviteRepo struct {
	repositories.EventInviteRepository
	invitedUsers map[string]bool
}

func (f *liveFakeInviteRepo) ExistsByEventAndUser(ctx context.Context, eventID, userID string) (bool, error) {
	return f.invitedUsers[userID], nil
}

const liveEventID = "11111111-1111-1111-1111-111111111111"

func newLiveTestServer(t *testing.T, visibility entities.Visibility) (*httptest.Server, *ws.EventHub, *security.JWTManager) {
	t.Helper()
	t.Setenv("JWT_SECRET", "test-secret")
	jwt, err := security.NewJWTManager()
	if err != nil {
		t.Fatal(err)
	}
	events := &handlerFakeEventRepo{event: &entities.Event{ID: liveEventID, OwnerID: "owner", Visibility: visibility}}
	invites := &liveFakeInviteRepo{invitedUsers: map[string]bool{"guest": true}}
	uc := usecases.NewEventUseCase(events, invites, nil, nil, nil, nil, nil, nil, nil)
	hub := ws.NewEventHub()
	uc.SetEventNotifier(hub)
	r := mux.NewRouter()
	r.HandleFunc("/api/v1/ws/events/{id}", NewEventLiveWSHandler(uc, jwt, hub).Upgrade)
	srv := httptest.NewServer(r)
	t.Cleanup(srv.Close)
	return srv, hub, jwt
}

func dialLive(t *testing.T, srv *httptest.Server, token string) (*websocket.Conn, int) {
	t.Helper()
	url := "ws" + strings.TrimPrefix(srv.URL, "http") + "/api/v1/ws/events/" + liveEventID
	if token != "" {
		url += "?token=" + token
	}
	conn, resp, err := websocket.DefaultDialer.Dial(url, nil)
	status := 0
	if resp != nil {
		status = resp.StatusCode
	}
	if err != nil {
		return nil, status
	}
	t.Cleanup(func() { conn.Close() })
	return conn, status
}

func readKinds(conn *websocket.Conn, wait time.Duration) []string {
	var kinds []string
	_ = conn.SetReadDeadline(time.Now().Add(wait))
	for {
		var m struct{ Type string }
		if err := conn.ReadJSON(&m); err != nil {
			return kinds
		}
		kinds = append(kinds, m.Type)
	}
}

func TestEventLiveWS_PrivateEventAccessAndAudience(t *testing.T) {
	srv, hub, jwt := newLiveTestServer(t, entities.VisibilityPrivate)
	token := func(user string) string {
		s, err := jwt.GenerateToken(user, user+"@example.com")
		if err != nil {
			t.Fatal(err)
		}
		return s
	}

	if _, status := dialLive(t, srv, ""); status != http.StatusForbidden {
		t.Fatalf("anonymous on private event: want 403, got %d", status)
	}
	if _, status := dialLive(t, srv, token("stranger")); status != http.StatusForbidden {
		t.Fatalf("uninvited user: want 403, got %d", status)
	}
	if _, status := dialLive(t, srv, "garbage"); status != http.StatusUnauthorized {
		t.Fatalf("bad token: want 401, got %d", status)
	}

	owner, _ := dialLive(t, srv, token("owner"))
	guest, _ := dialLive(t, srv, token("guest"))
	if owner == nil || guest == nil {
		t.Fatal("owner and invited guest should connect")
	}
	time.Sleep(50 * time.Millisecond) // let both register

	hub.SeatingChanged(liveEventID)
	hub.GuestsChanged(liveEventID)

	if got := readKinds(owner, time.Second); len(got) != 2 {
		t.Fatalf("owner: want seating + guests, got %v", got)
	}
	if got := readKinds(guest, time.Second); len(got) != 1 || got[0] != "seating" {
		t.Fatalf("guest: want only seating, got %v", got)
	}
}

func TestEventLiveWS_PublicEventAllowsAnonymous(t *testing.T) {
	srv, hub, _ := newLiveTestServer(t, entities.VisibilityPublic)
	conn, status := dialLive(t, srv, "")
	if conn == nil {
		t.Fatalf("anonymous on public event should connect, got %d", status)
	}
	time.Sleep(50 * time.Millisecond)
	hub.GuestsChanged(liveEventID)
	hub.SeatingChanged(liveEventID)
	if got := readKinds(conn, time.Second); len(got) != 1 || got[0] != "seating" {
		t.Fatalf("anonymous: want only seating, got %v", got)
	}
}
