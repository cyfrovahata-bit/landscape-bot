# Ландшафтний острів — тестове середовище

Railway project GreenHand-Test, environment test, independent PostgreSQL.
The test branch is based on the exact deployed main source. The frontend,
styles, migrations, business routes, payroll and approval logic are unchanged.
Only infrastructure adapters and browser authentication differ in test mode.

- No production database, Google secrets, Telegram token, or webhook.
- Startup fails unless the designated Railway project and environment,
  private Postgres endpoint, and a strong test password are present.
- Seed is idempotent; it never removes test reports or overwrites dictionaries.
- Basic authentication: user names admin, admin2, north, south, west; password
  is stored only in the test service's TEST_ACCESS_PASSWORD. Separate browser
  contexts allow independent role testing. Admin/new style behaves as in main.
- Accounting output is captured in test_accounting_rows; notifications are
  suppressed; uploaded test photos are stored as data URLs.
- For future updates, merge main into the test branch, test there, and deploy
  production only through the normal approved main release procedure.
- No production settings should be added to the test service.
