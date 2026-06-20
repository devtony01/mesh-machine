// thread pool worker
// 1. start inside a worker thread
// 2. load the configured processor module
// 3. notify parent that worker is ready
// 4. wait for run messages
// 5. execute processor(payload)
// 6. post either result or normalized error back to parent
