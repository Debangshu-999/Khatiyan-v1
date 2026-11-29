-- P3.11.a (user, 2026-11-27): the sharing types a property offers are its active
-- room types. The separate list the property form wrote could drift from them
-- (a type retired, a sharing ticked with no room type behind it). From now on
-- the server keeps it in step with the room types; this brings every property
-- in step once.

DELETE FROM property.property_available_sharing_types;

INSERT INTO property.property_available_sharing_types (property_id, sharing_type)
SELECT DISTINCT mold.property_id, mold.sharing_type
FROM property.room_molds mold
WHERE mold.is_active = true;
