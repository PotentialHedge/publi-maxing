# The velospot API (what publimaxxing uses)

PubliBike's web app (`web.publibike.ch`, Flutter) talks to an undocumented API. Nothing
here is official; it can change at any time. Last checked 2026-11-28 with a real login.

Base URL: `https://velospot.info/customer/public/api`. CORS is `*`. Responses include
`x-ratelimit-limit: 500` (per window, per client IP). A `laravel_session` cookie comes
back on every call; nothing needs it.

The login calls (`loginProcess`, `verifyOtpCode`) run in the rider's browser
(`src/lib/velospot-browser.ts`); the rest run on our server (`src/server/velospot.ts`)
with the token the browser hands over, which is logged out after the import and never
stored. Browsers can't set `User-Agent`, so login calls carry the browser's own.

**We only ever call the endpoints below.** Never billing, unlock, rent or account
changes (see PLAN.md §2).

## Login

1. `POST /pbvsng/loginProcess`, JSON `{"phoneNumber": "+41791234567"}`
   → `200 {"loginToken": "<string>"}` and an SMS with a 6-digit code goes out.
   `{"phoneNumber", "loginToken"}` re-uses an earlier login token.
2. (optional) `POST /pbvsng/resendSMSProcess` with header `AuthenticationToken: <loginToken>`.
3. `POST /pbvsng/verifyOtpCode`, JSON `{"otpCode": 123456, "loginToken": "<loginToken>"}`
   (`otpCode` is a **number**) → `200 {"authenticationToken": "<40 chars>"}`.

All authenticated calls send the header `AuthenticationToken: <authenticationToken>`.

- `GET /pbvsng/session`: 401 when the token is no longer valid.
- `POST /pbvsng/logoutProcess`: invalidates the token. We call it after every import.

## User

`GET /pbvsng/getUserDetails` returns `id`, `firstName`, `lastName`, `email`, `phoneNumber`,
`language`, `subscriptionList`, payment and access-media fields, … We keep **only `id`**
(as `riders.pb_user_id`) and never store the rest.

## Ride history

`GET /pbvsng/getUserRideHistory?paginationOffset=0&paginationLimit=100` returns a JSON
array, newest first. A page shorter than the limit is the last one. One real account
returned 981 rides covering about a year.

```json
{
  "id": "SFFYc1Yx…T09", // stable, unique per ride (base64)
  "startDate": "2026-11-28 13:28:05", // local time, Europe/Zurich, no offset
  "endDate": "2026-11-28 13:38:58",
  "durationInMinute": 11, // rounded up; we compute seconds from the dates
  "usedDurationIncluded": 11,
  "creditUsed": 0,
  "invoiceId": null,
  "invoiceNumber": "-",
  "usedSubscription": "BusinessBike Local Zürich - ETHZ",
  "startStation": "Bahnhof Stettbach - Zürich", // name only, no start id
  "endStation": "Flugplatz Dübendorf - Zürich",
  "endStationId": "1278", // = GBFS station_id
  "status": "completed",
  "vehicleId": "aldZ…T09",
  "vehicleType": 2, // 1 bike, 2 e-bike, 5 e-scooter (see tracker README)
  "vehicleNumber": "21583"
}
```

Start-station names match the GBFS `station_information.name` exactly (980/981 in the
sample; the miss was `"Free floating station"`), so the start id comes from the name.

## Stations

- `GET /pbvsng/stations` (public): ids, coordinates, live counts, **no names**.
- GBFS: `https://sharedmobility.ch/v2/gbfs/velospot/station_information` needs an
  `Authorization: <contact email>` header (see SFOE/sharedmobility "Access the data").
  `region_id = "36"` is Zürich. Licence: open use, credit the source.
