-- Apply after migrations. Preserve any account with this username.
INSERT INTO "User" ("username", "passwordHash", "roleId", "blocked", "updatedAt")
SELECT 'ArtemKV', '$2b$12$zjdSIOJxXfVOJQLPgevo1O9rIhK5cp9Uj8nU8ehvMTms.CCtHXAGe', "id", false, CURRENT_TIMESTAMP
FROM "Role" WHERE "code" = 'ADMIN'
ON CONFLICT ("username") DO NOTHING;
