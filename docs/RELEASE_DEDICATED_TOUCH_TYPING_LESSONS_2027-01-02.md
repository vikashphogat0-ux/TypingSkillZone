# Dedicated Touch Typing Lesson Workspaces

Release scope:
- Separate the Academy lesson catalogue from the lesson practice workspace.
- Open a dedicated practice page when a learner selects a lesson.
- Keep 3-minute and 5-minute timed sessions, lesson-specific instructions, typing metrics, keyboard and finger guidance in the practice workspace.
- Return to the catalogue at the previously selected scroll position.
- Open adaptive weak-key drills in the dedicated practice workspace.
- Add a compact learning overview and responsive catalogue/practice layouts.

Implementation:
- `frontend/app/learn.js`
- `frontend/styles/app.css`

Source merge:
- PR #178
- Merge commit: `88971e65f8e5697345141a4318a11f834fc6129d`

Data safety:
- Frontend-only release.
- No production D1 migration, reset, deletion or data rewrite is included.
- Existing Worker bindings, authentication and passage data remain unchanged.

Release validation is performed by the production deployment workflow after successful main-branch CI.
