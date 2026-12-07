package handlers

import (
	"context"
	"net/http"
	"time"
)

// readyTimeout bounds the database ping so a stuck DB fails the check quickly.
const readyTimeout = 2 * time.Second

// HealthHandler serves unauthenticated health checks for load balancers and orchestrators.
type HealthHandler struct {
	pingDB func(ctx context.Context) error
}

func NewHealthHandler(pingDB func(ctx context.Context) error) *HealthHandler {
	return &HealthHandler{pingDB: pingDB}
}

// Live: GET /health — the process is up and serving. Never touches dependencies,
// so a database outage doesn't get the server restarted.
func (h *HealthHandler) Live(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	respondWithJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

// Ready: GET /health/ready — the server can handle requests (database reachable).
func (h *HealthHandler) Ready(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	ctx, cancel := context.WithTimeout(r.Context(), readyTimeout)
	defer cancel()
	if h.pingDB == nil || h.pingDB(ctx) != nil {
		respondWithJSON(w, http.StatusServiceUnavailable, map[string]string{"status": "unavailable", "database": "down"})
		return
	}
	respondWithJSON(w, http.StatusOK, map[string]string{"status": "ok", "database": "ok"})
}
