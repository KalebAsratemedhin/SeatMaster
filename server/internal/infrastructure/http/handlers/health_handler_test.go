package handlers

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestHealth(t *testing.T) {
	cases := []struct {
		name     string
		ping     func(context.Context) error
		ready    bool
		wantCode int
		wantBody string
	}{
		{"live ignores db", func(context.Context) error { return errors.New("down") }, false, http.StatusOK, `"status":"ok"`},
		{"ready with db up", func(context.Context) error { return nil }, true, http.StatusOK, `"database":"ok"`},
		{"ready with db down", func(context.Context) error { return errors.New("down") }, true, http.StatusServiceUnavailable, `"database":"down"`},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			h := NewHealthHandler(c.ping)
			rec := httptest.NewRecorder()
			if c.ready {
				h.Ready(rec, httptest.NewRequest(http.MethodGet, "/health/ready", nil))
			} else {
				h.Live(rec, httptest.NewRequest(http.MethodGet, "/health", nil))
			}
			if rec.Code != c.wantCode || !strings.Contains(rec.Body.String(), c.wantBody) {
				t.Fatalf("got %d %s, want %d containing %s", rec.Code, rec.Body.String(), c.wantCode, c.wantBody)
			}
		})
	}
}
