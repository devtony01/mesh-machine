// thread pool tests
// 1. create a pool with a small worker count
// 2. submit multiple cpu-bound tasks
// 3. assert all results are returned correctly
// 4. assert workers are reused across tasks
// 5. assert closing the pool rejects future work
// 6. assert worker failure rejects the active task cleanly
