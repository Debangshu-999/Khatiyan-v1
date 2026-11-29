-- Payment, billing and damage notifications wrote the property's id but not its
-- name, so their cards showed no property while every other card did (user,
-- 2026-11-27). New ones get the name when they are created. This gives the ones
-- already sent the name of the property their id points at.
-- Idempotent: only rows that have an id and no name are touched.

UPDATE notification.notifications n
SET data = jsonb_set(n.data, '{propertyName}', to_jsonb(p.name), true)
FROM property.properties p
WHERE n.data ? 'propertyId'
  AND NOT n.data ? 'propertyName'
  AND p.id::text = n.data->>'propertyId';
