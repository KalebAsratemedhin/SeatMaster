package handlers

import (
	"net/http"
	"strings"

	"github.com/KalebAsratemedhin/seatmaster/internal/infrastructure/http/ws"
	"github.com/KalebAsratemedhin/seatmaster/internal/infrastructure/security"
)

// UserLiveWSHandler streams "your data changed" signals (e.g. invitations) to one signed-in user.
type UserLiveWSHandler struct {
	jwt *security.JWTManager
	hub *ws.UserHub
}

func NewUserLiveWSHandler(jwt *security.JWTManager, hub *ws.UserHub) *UserLiveWSHandler {
	return &UserLiveWSHandler{jwt: jwt, hub: hub}
}

// Upgrade: GET /api/v1/ws/me?token=… (token required).
func (h *UserLiveWSHandler) Upgrade(w http.ResponseWriter, r *http.Request) {
	tokenStr := r.URL.Query().Get("token")
	if tokenStr == "" {
		if ah := r.Header.Get("Authorization"); len(ah) > 7 && strings.EqualFold(ah[:7], "Bearer ") {
			tokenStr = ah[7:]
		}
	}
	if tokenStr == "" {
		http.Error(w, "missing token", http.StatusUnauthorized)
		return
	}
	claims, err := h.jwt.ValidateToken(tokenStr)
	if err != nil || claims.UserID == "" {
		http.Error(w, "invalid token", http.StatusUnauthorized)
		return
	}

	conn, err := wsUpgrader.Upgrade(w, r, nil)
	if err != nil {
		return
	}
	client := &ws.UserClient{UserID: claims.UserID, Send: make(chan []byte, 16)}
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
