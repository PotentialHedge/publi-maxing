# The velospot API (what publimaxxing uses)

PubliBike's web app (`web.publibike.ch`, Flutter) talks to an undocumented API. Nothing
here is official; it can change at any time. Last checked 2026-11-28 with a real login.

Base URL: `https://velospot.info/customer/public/api`. CORS is `*`. Responses include
`x-ratelimit-limit: 500` (per window, per client IP). A `laravel_session` cookie comes
back on every call; nothing needs it.

The login calls (`loginProcess`, `verifyOtpCode`) run in the rider's browser
(`src/lib/velospot-browser.ts`); the rest run on our server (`src/server/velospot.ts`)
with the token the browser hands over, which is logged out after the import and never
stored (with opt-in daily sync the browser keeps it and hands it over once a day). Browsers can't set `User-Agent`, so login calls carry the browser's own.

**We only ever call the endpoints below.** Never billing, unlock, rent or account
changes (see "Privacy and PubliBike's terms" in the README).

## Login

1. `POST /pbvsng/loginProcess`, JSON `{"phoneNumber": "+41791234567"}`
   → `200 {"loginToken": "<string>"}` and an SMS with a 6-digit code goes out.
   `{"phoneNumber", "loginToken"}` re-uses an earlier login token.
2. (optional) `POST /pbvsng/resendSMSProcess` with header `AuthenticationToken: <loginToken>`.
3. `POST /pbvsng/verifyOtpCode`, JSON `{"otpCode": 123456, "loginToken": "<loginToken>"}`
   (`otpCode` is a **number**) → `200 {"authenticationToken": "<40 chars>"}`.

All authenticated calls send the header `AuthenticationToken: <authenticationToken>`.

- `GET /pbvsng/session`: 401 when the token is no longer valid.
- `POST /pbvsng/logoutProcess`: invalidates the token. We call it after every import, except
  for riders on daily sync (then when they stop syncing, log out or delete their account).

## User

`GET /pbvsng/getUserDetails` returns `id`, `firstName`, `lastName`, `email`, `phoneNumber`,
`language`, `subscriptionList`, payment and access-media fields, … We keep **only `id`**
(as `riders.pb_user_id`) and never store the rest.

## Ride history

`GET /pbvsng/getUserRideHistory?paginationOffset=0&paginationLimit=100` returns a JSON
array, newest first. A page shorter than the limit is the last one.

```json
{
  "id": "<base64>", // stable, unique per ride
  "startDate": "2026-01-15 08:12:40", // local time, Europe/Zurich, no offset
  "endDate": "2026-01-15 08:21:05",
  "durationInMinute": 9, // rounded up; we compute seconds from the dates
  "usedDurationIncluded": 9,
  "creditUsed": 0,
  "invoiceId": null,
  "invoiceNumber": "-",
  "usedSubscription": "<subscription name>",
  "startStation": "Central - Zürich", // name only, no start id
  "endStation": "Bellevue - Zürich",
  "endStationId": "<GBFS station_id>",
  "status": "completed",
  "vehicleId": "<base64>",
  "vehicleType": 2, // 1 bike, 2 e-bike, 5 e-scooter
  "vehicleNumber": "<number>"
}
```

Start-station names match the GBFS `station_information.name` exactly (the exception is
`"Free floating station"`), so the start id comes from the name.

## Stations

- `GET /pbvsng/stations` (public): ids, coordinates, live counts, **no names**.
- GBFS: `https://sharedmobility.ch/v2/gbfs/velospot/station_information` needs an
  `Authorization: <contact email>` header (see SFOE/sharedmobility "Access the data").
  `region_id = "36"` is Zürich. Licence: open use, credit the source.
