// TanStack Query keys for the /cms data, in one place because changes in one
// area show up in another: a role's name appears on users, a department's on
// roles. Every key for one area starts with its prefix here, so one
// invalidation refreshes the list and anything open.
export const USERS_KEY = ['cms', 'users'] as const
export const ROLES_KEY = ['cms', 'roles'] as const
export const DEPARTMENTS_KEY = ['cms', 'departments'] as const
export const PERMISSIONS_KEY = ['cms', 'permissions'] as const
export const LANGUAGES_KEY = ['cms', 'languages'] as const
// The content types feed the menu and the dashboard; their item counts move
// with every create, delete and restore, which invalidate this key.
export const CONTENT_TYPES_KEY = ['cms', 'content-types'] as const
export const CONTENT_ITEMS_KEY = ['cms', 'content-items'] as const
// The library, its pages and each file's detail. An upload, an edit or a
// delete invalidates all of them, since one file shows in all.
export const MEDIA_KEY = ['cms', 'media'] as const
// Waiting changes, their counts (the menu badges) and each change: a save,
// an approval or a withdrawal moves all of them (cms-guide.md §9.3).
export const APPROVALS_KEY = ['cms', 'approvals'] as const
// The approval switch (§9.3), read by every editor's button labels via `can`.
export const APPROVAL_SETTING_KEY = ['cms', 'settings', 'approval'] as const
// cms-guide.md §10: menus, site settings (settings, contacts, themes) and
// the managed tag groups. The page form's tag picker reads TAGS_KEY (GET
// /cms/tags), so a change to tags invalidates both.
export const MENUS_KEY = ['cms', 'menus'] as const
export const SITE_KEY = ['cms', 'site'] as const
export const TAG_GROUPS_KEY = ['cms', 'tag-groups'] as const
export const TAGS_KEY = ['cms', 'tags'] as const
