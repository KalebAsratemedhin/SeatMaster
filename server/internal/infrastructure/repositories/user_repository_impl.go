package repositories

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/KalebAsratemedhin/seatmaster/internal/domain/entities"
	"github.com/KalebAsratemedhin/seatmaster/internal/domain/repositories"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type userRepositoryImpl struct {
	db *gorm.DB
}

func NewUserRepository(db *gorm.DB) repositories.UserRepository {
	return &userRepositoryImpl{db: db}
}

func (r *userRepositoryImpl) Create(ctx context.Context, user *entities.User) error {
	if user.ID == "" {
		user.ID = uuid.New().String()
	}
	result := r.db.WithContext(ctx).Create(user)
	if result.Error != nil {
		return result.Error
	}
	return nil
}

func (r *userRepositoryImpl) FindByEmail(ctx context.Context, email string) (*entities.User, error) {
	var user entities.User
	result := r.db.WithContext(ctx).Where("email = ?", email).First(&user)
	if result.Error != nil {
		if errors.Is(result.Error, gorm.ErrRecordNotFound) {
			return nil, result.Error
		}
		return nil, result.Error
	}
	return &user, nil
}

func (r *userRepositoryImpl) FindByID(ctx context.Context, id string) (*entities.User, error) {
	var user entities.User
	result := r.db.WithContext(ctx).First(&user, "id = ?", id)
	if result.Error != nil {
		if errors.Is(result.Error, gorm.ErrRecordNotFound) {
			return nil, result.Error
		}
		return nil, result.Error
	}
	return &user, nil
}

func (r *userRepositoryImpl) ExistsByEmail(ctx context.Context, email string) (bool, error) {
	var count int64
	result := r.db.WithContext(ctx).Model(&entities.User{}).Where("email = ?", email).Count(&count)
	if result.Error != nil {
		return false, result.Error
	}
	return count > 0, nil
}

func (r *userRepositoryImpl) ExistsByID(ctx context.Context, id string) (bool, error) {
	var count int64
	err := r.db.WithContext(ctx).Model(&entities.User{}).Where("id = ?", id).Count(&count).Error
	if err != nil {
		return false, err
	}
	return count > 0, nil
}

func (r *userRepositoryImpl) Update(ctx context.Context, user *entities.User) error {
	result := r.db.WithContext(ctx).Model(user).Updates(map[string]interface{}{
		"first_name": user.FirstName,
		"last_name":  user.LastName,
		"phone":      user.Phone,
		"avatar_url": user.AvatarURL,
		"updated_at": user.UpdatedAt,
	})
	if result.Error != nil {
		return result.Error
	}
	return nil
}

func (r *userRepositoryImpl) UpdatePassword(ctx context.Context, userID string, hashedPassword string) error {
	return r.db.WithContext(ctx).Model(&entities.User{}).Where("id = ?", userID).Updates(map[string]interface{}{
		"password":   hashedPassword,
		"updated_at": time.Now().UTC(),
	}).Error
}

func (r *userRepositoryImpl) Delete(ctx context.Context, id string) error {
	res := r.db.WithContext(ctx).Where("id = ?", id).Delete(&entities.User{})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return nil
}
// userSearchHaystack must match the expression indexed by idx_users_search_trgm
// (migration 000018) so LIKE '%…%' and word-similarity lookups use the trigram index.
const userSearchHaystack = `lower(email || ' ' || coalesce(first_name, '') || ' ' || coalesce(last_name, ''))`

// maxSearchTokens bounds the per-word filters a single query can add.
const maxSearchTokens = 5

func escapeLike(s string) string {
	return strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(s)
}

func (r *userRepositoryImpl) Search(ctx context.Context, query, excludeID string, limit, offset int) ([]*entities.User, int64, error) {
	q := strings.ToLower(strings.TrimSpace(query))
	if q == "" {
		return []*entities.User{}, 0, nil
	}
	if limit <= 0 {
		limit = 20
	}
	if offset < 0 {
		offset = 0
	}
	tokens := strings.Fields(q)
	if len(tokens) > maxSearchTokens {
		tokens = tokens[:maxSearchTokens]
	}

	// Every word must appear somewhere in email/name ("ann smi" → Anna Smith),
	// or the whole query must be close to a word in it (typos: "jonh" → john).
	tokenConds := make([]string, len(tokens))
	args := []interface{}{}
	for i, t := range tokens {
		tokenConds[i] = userSearchHaystack + ` LIKE ?`
		args = append(args, "%"+escapeLike(t)+"%")
	}
	where := `((` + strings.Join(tokenConds, " AND ") + `) OR ? <% ` + userSearchHaystack + `)`
	args = append(args, q)
	if excludeID != "" {
		where += ` AND id::text <> ?`
		args = append(args, excludeID)
	}

	db := r.db.WithContext(ctx).Model(&entities.User{}).Where(where, args...)

	var total int64
	if err := db.Session(&gorm.Session{}).Count(&total).Error; err != nil {
		return nil, 0, err
	}
	if total == 0 {
		return []*entities.User{}, 0, nil
	}

	prefix := escapeLike(q) + "%"
	order := gorm.Expr(
		`lower(email) = ? DESC, (`+userSearchHaystack+` LIKE ? OR ' ' || `+userSearchHaystack+` LIKE ?) DESC, word_similarity(?, `+userSearchHaystack+`) DESC, email ASC`,
		q, prefix, "% "+prefix, q,
	)
	var users []*entities.User
	if err := db.Session(&gorm.Session{}).
		Select("id, email, first_name, last_name, avatar_url").
		Clauses(clause.OrderBy{Expression: order}).
		Limit(limit).Offset(offset).
		Find(&users).Error; err != nil {
		return nil, 0, err
	}
	return users, total, nil
}
