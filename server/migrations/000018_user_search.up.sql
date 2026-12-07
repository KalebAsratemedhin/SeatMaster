-- Partial / typo-tolerant user search (GET /api/v1/users/search).
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Keep this expression identical to userSearchHaystack in user_repository_impl.go.
CREATE INDEX IF NOT EXISTS idx_users_search_trgm ON users
    USING gin ((lower(email || ' ' || coalesce(first_name, '') || ' ' || coalesce(last_name, ''))) gin_trgm_ops);
