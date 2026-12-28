-- Apply after migrations. Preserve any account with this username.
INSERT INTO "User" ("fullName", "username", "passwordHash", "roleId", "departmentId", "blocked", "updatedAt")
SELECT 'ArtemKV', 'ArtemKV', '$2b$12$zjdSIOJxXfVOJQLPgevo1O9rIhK5cp9Uj8nU8ehvMTms.CCtHXAGe', "id", (SELECT "id" FROM "departments" WHERE "name" = 'Центр мониторинга и администрации' ORDER BY "id" LIMIT 1), false, CURRENT_TIMESTAMP
FROM "Role" WHERE "code" = 'ADMIN'
ON CONFLICT ("username") DO NOTHING;
