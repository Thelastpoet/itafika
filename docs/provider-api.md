# Provider API

This is for a transporter that has its own software and wants to receive bookings from Itafika. A
transporter without software doesn't need it. Its prices can be added on the
[website](https://itafika-tuu.pages.dev/contribute/).

## Get a token

The person running Itafika creates the token ([how](deploy-worker.md#give-a-transporter-access))
and gives it to you. It is shown once, so keep it safe. Send it with every request:

```
Authorization: Bearer <token>
```

Once you have a token, every booking for you waits for your answer. **After 24 hours without one,
the booking is cancelled.**

## Answer a booking

List the bookings waiting for you:

```bash
curl "https://itafika-api.emcie4.workers.dev/v1/provider/bookings?status=pending" \
  -H "Authorization: Bearer $TOKEN"
```

```json
{
  "bookings": [
    {
      "id": "pbt_0123456789abcdef01234567",
      "tracking_id": "trk_0123456789abcdef0123456789abcdef",
      "status": "pending",
      "created_at": "2026-12-22T09:00:00.000Z",
      "expires_at": "2026-12-23T09:00:00.000Z"
    }
  ]
}
```

`GET /v1/provider/bookings/{id}` adds the route, the price, the shop's order reference and, if the
shop gave one, a link to its handoff page. Itafika doesn't have the customer's details. The shop
shares them on that page.

Then accept it, or reject it with a reason:

```bash
curl -X POST https://itafika-api.emcie4.workers.dev/v1/provider/bookings/{id}/accept \
  -H "Authorization: Bearer $TOKEN"

curl -X POST https://itafika-api.emcie4.workers.dev/v1/provider/bookings/{id}/reject \
  -H "Authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' \
  -d '{"note":"No bus on that day"}'
```

Rejecting cancels the delivery.

## Update tracking

After you accept, send each step as it happens:

```bash
curl -X POST https://itafika-api.emcie4.workers.dev/v1/provider/bookings/{id}/events \
  -H "Authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' \
  -d '{"status":"in_transit"}'
```

The statuses, in order, are `package_picked`, `in_transit`, `at_sorting_hub`, `ready_for_pickup`
and `delivered`. You can skip steps but not go back. You can add a `note`, but don't put customer
details in it.

## Change your prices

`POST /v1/provider/submissions` suggests a change to your own prices or details. A reviewer checks
it before it goes live. The fields are in [`spec/openapi.yaml`](../spec/openapi.yaml).

## Errors

| Status | `error.code` | Meaning |
|--------|--------------|---------|
| `400` | `invalid_request` | Something is missing or wrong, such as a rejection without a note |
| `401` | `unauthorized` | The token is missing, wrong or switched off |
| `403` | `forbidden` | You tried to change another transporter's data |
| `404` | `not_found` | There is no such booking for you |
| `409` | `invalid_task_state` | It was already answered, has expired, or isn't accepted yet |
| `409` | `invalid_status_transition` | That status can't follow the current one |
