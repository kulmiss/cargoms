# Roles

| | |
| --- | --- |
| Page | `/roles` |
| Right | `roles.manage` |
| API | `/roles`, `/roles/:id` |
| Table | `Role` |

<Picture src="roles.webp" text="Tick what a role may do." />

A role has a name, a list of rights, and the tick "Sees all branches". What the parts mean: [Who may do what](/how/access).

## Rules

- You can only give rights that you have yourself. The driver right is the one exception.
- Company rights, like prices, need "Sees all branches".
- Ready-made roles cannot be removed. Their rights can be changed.
- The super admin role cannot be changed.
- Only the super admin can change the owner role.
- A role with workers in it cannot be removed.
- "Sees all branches" cannot be taken away while an active worker with this role has no branch.
- When a role becomes strong, its workers must log in again, with the second step.

Files: `src/app/api/v1/roles`, `src/lib/permissions.ts`.
