package usecases

import (
	"testing"
	"time"
)

func TestIsPastEventDate(t *testing.T) {
	now := time.Date(2026, 12, 14, 10, 0, 0, 0, time.UTC)
	day := func(s string) time.Time {
		d, err := time.Parse("2006-01-02", s)
		if err != nil {
			t.Fatal(err)
		}
		return d
	}
	cases := map[string]bool{
		"2026-12-12": true,  // two days ago
		"2026-12-13": false, // yesterday in UTC may still be today for the host
		"2026-12-14": false,
		"2027-01-01": false,
	}
	for date, want := range cases {
		if got := isPastEventDate(day(date), now); got != want {
			t.Errorf("isPastEventDate(%s) = %v, want %v", date, got, want)
		}
	}
}
