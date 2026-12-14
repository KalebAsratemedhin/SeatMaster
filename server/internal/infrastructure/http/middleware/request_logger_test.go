package middleware

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gorilla/websocket"
)

func TestRequestLoggerAllowsWebSocketUpgrade(t *testing.T) {
	up := websocket.Upgrader{CheckOrigin: func(*http.Request) bool { return true }}
	srv := httptest.NewServer(RequestLogger(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		c, err := up.Upgrade(w, r, nil)
		if err != nil {
			return
		}
		_ = c.Close()
	})))
	defer srv.Close()

	c, resp, err := websocket.DefaultDialer.Dial("ws"+strings.TrimPrefix(srv.URL, "http"), nil)
	if err != nil {
		status := 0
		if resp != nil {
			status = resp.StatusCode
		}
		t.Fatalf("upgrade through RequestLogger failed: %v (status %d)", err, status)
	}
	_ = c.Close()
}

func TestRedactQueryHidesToken(t *testing.T) {
	got := redactQuery("token=secret.jwt.value&x=1")
	if strings.Contains(got, "secret") || !strings.Contains(got, "x=1") {
		t.Fatalf("unexpected redaction: %q", got)
	}
}
