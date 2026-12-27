# Feature Switches page

| | |
| --- | --- |
| Page | `/features` |
| Right | `features.manage` (super admin) |
| API | `GET` and `POST /features`, `GET /features/history` |
| Tables | `FeatureSwitch`, `FeatureSwitchChange` |

<Picture src="features.webp" text="Each feature has a switch." />

Saving has two steps. First the page asks the server: "What else will change?" (`confirm: false`). It shows the list. Then it saves (`confirm: true`).

How switches work in the code: [Feature switches](/how/switches). How to add one: [Add a feature](/how-to/add-a-feature).
