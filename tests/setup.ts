/**
 * React 19's development build prints a deprecation warning every time the
 * test renderer is created. It is noise, not a failure, so this drops exactly
 * that message while keeping every other `console.error` visible.
 */
const originalConsoleError = console.error;

beforeAll(() => {
  jest.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
    if (
      typeof args[0] === 'string' &&
      args[0].includes('react-test-renderer is deprecated')
    ) {
      return;
    }
    originalConsoleError(...args);
  });
});

afterAll(() => {
  jest.restoreAllMocks();
});
