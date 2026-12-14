package handlers

import (
	"net/http"
	"strings"
	"time"

	"github.com/KalebAsratemedhin/seatmaster/internal/application/usecases"
	"github.com/KalebAsratemedhin/seatmaster/internal/infrastructure/http/ws"
	"github.com/KalebAsratemedhin/seatmaster/internal/infrastructure/security"
	"github.com/gorilla/websocket"
)

// EventLiveWSHandler streams "seating changed" / "guests changed" signals for one event.
type EventLiveWSHandler struct {
	eventUseCase *usecases.EventUseCase
	jwt          *security.JWTManager
	hub          *ws.EventHub
}

func NewEventLiveWSHandler(eventUseCase *usecases.EventUseCase, jwt *security.JWTManager, hub *ws.EventHub) *EventLiveWSHandler {
	return &EventLiveWSHandler{eventUseCase: eventUseCase, jwt: jwt, hub: hub}
}

// Upgrade: GET /api/v1/ws/events/{id}?token=… (token optional for public events).
func (h *EventLiveWSHandler) Upgrade(w http.ResponseWriter, r *http.Request) {
	eventID, err := parseIDFromPath(r)
	if err != nil {
		http.Error(w, "invalid event id", http.StatusBadRequest)
		return
	}
	tokenStr := r.URL.Query().Get("token")
	if tokenStr == "" {
		if ah := r.Header.Get("Authorization"); len(ah) > 7 && strings.EqualFold(ah[:7], "Bearer ") {
			tokenStr = ah[7:]
		}
	}
	userID := ""
	if tokenStr != "" {
		claims, err := h.jwt.ValidateToken(tokenStr)
		if err != nil {
			http.Error(w, "invalid token", http.StatusUnauthorized)
			return
		}
		userID = claims.UserID
	}
	canView, isOwner, err := h.eventUseCase.LiveAccess(r.Context(), eventID, userID)
	if err != nil || !canView {
		http.Error(w, "forbidden", http.StatusForbidden)
		return
	}

	conn, err := wsUpgrader.Upgrade(w, r, nil)
	if err != nil {
		return
	}
	client := &ws.EventClient{EventID: eventID, IsOwner: isOwner, Send: make(chan []byte, 16)}
	h.hub.Register(client)
	defer h.hub.Unregister(client)

	done := make(chan struct{})
	go func() {
		defer close(done)
		liveWritePump(conn, client.Send)
	}()
	liveReadPump(conn)
	_ = conn.Close()
	h.hub.Unregister(client) // stops the write pump
	<-done
}

// liveWritePump forwards hub signals to the socket and pings to keep it alive.
// It returns when the hub closes send (on Unregister) or a write fails.
func liveWritePump(conn *websocket.Conn, send <-chan []byte) {
	ticker := time.NewTicker(54 * time.Second)
	defer ticker.Stop()
	for {
		select {
		case msg, ok := <-send:
			_ = conn.SetWriteDeadline(time.Now().Add(10 * time.Second))
			if !ok {
				_ = conn.WriteMessage(websocket.CloseMessage, []byte{})
				return
			}
			if err := conn.WriteMessage(websocket.TextMessage, msg); err != nil {
				_ = conn.Close() // unblocks the read pump
				return
			}
		case <-ticker.C:
			_ = conn.SetWriteDeadline(time.Now().Add(10 * time.Second))
			if err := conn.WriteMessage(websocket.PingMessage, nil); err != nil {
				_ = conn.Close()
				return
			}
		}
	}
}

// liveReadPump only keeps the connection alive (pongs) and notices disconnects;
// the client never sends anything meaningful on these sockets.
func liveReadPump(conn *websocket.Conn) {
	conn.SetReadLimit(512)
	_ = conn.SetReadDeadline(time.Now().Add(60 * time.Second))
	conn.SetPongHandler(func(string) error {
		return conn.SetReadDeadline(time.Now().Add(60 * time.Second))
	})
	for {
		if _, _, err := conn.ReadMessage(); err != nil {
			return
		}
	}
}
