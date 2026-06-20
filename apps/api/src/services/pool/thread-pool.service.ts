// thread pool service
// 1. create a fixed number of worker threads
// 2. keep an in-memory queue of pending tasks
// 3. when a worker becomes idle, assign the next queued task
// 4. reject submissions if the pool is closed or queue is full
// 5. reuse workers across many cpu-bound tasks
// 6. normalize worker results and failures for callers
// 7. expose:
//    - createThreadPool(...)
//    - run(payload)
//    - close()

// scheduling algorithm
// 1. submit task
// 2. append to queue
// 3. scan for an idle worker
// 4. if found, send task immediately
// 5. when worker responds, resolve/reject task promise
// 6. schedule the next queued task

// boundaries
// 1. use only for local cpu-heavy work
// 2. do not use for normal i/o
// 3. do not use for BullMQ job orchestration
// 4. do not use for remote modal/inference execution
