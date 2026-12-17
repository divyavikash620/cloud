import type { Scenario } from "../model";
export type Level = {
  id: string;
  title: string;
  objective: string;
  prerequisites: string[];
  initial: Scenario | null;
  allowed: string[];
  hint: string;
  explanation: string;
  lab?: string;
};
export type Progress = Record<string, boolean>;
type Lesson = {
  topic: string;
  title: string;
  body: string;
  key: string;
  question: string;
  answers: [string, string];
  reflection: string;
  hint: string;
};
export const lessons: Record<string, Lesson> = {
  first: {
    topic: "Requests and responses",
    title: "What happens when you visit a website?",
    body: "Your browser sends an HTTP request. A server processes it and returns a response. In our model the load balancer picks a worker, even when only one is available. Service time is how long the worker spends on the request.",
    key: "A worker handles one request at a time. The simulated clock skips network travel and jumps to the next event.",
    question:
      "A request arrives at 0 ms. An idle worker needs 40 ms of service. When does the request finish?",
    answers: ["Immediately, when it arrives", "After 40 ms of service"],
    reflection:
      "Look at the timestamps for service start and completion. Their difference is the service time.",
    hint: "Look for four events with the same request ID.",
  },
  overload: {
    topic: "Queues and capacity",
    title: "Where does the next request go?",
    body: "Imagine a single cashier and a waiting area with one chair. A busy worker takes requests from a first-in, first-out (FIFO) queue. An arrival that finds the queue full is rejected.",
    key: "The active request occupies the worker, outside the waiting queue. A bigger queue buys time during a burst.",
    question:
      "Four requests arrive together at one idle worker with a single waiting slot. What will you see?",
    answers: [
      "One starts, one waits and two are rejected",
      "All four wait for service",
    ],
    reflection:
      "Watch the active slot and the queue separately as you step through the burst.",
    hint: "Compare the arrival interval with service time.",
  },
  divide: {
    topic: "Round-robin routing",
    title: "How can two workers share the load?",
    body: "A load balancer chooses a destination for every arrival. Round robin takes turns in server order. With two workers it sends requests 1 and 3 to the first worker, and 2 and 4 to the second.",
    key: "Each worker has its own queue. A full queue can cause rejection even if another server has room.",
    question:
      "With arrivals every 20 ms, how much time separates assignments to the same worker when two alternate?",
    answers: ["20 ms", "40 ms"],
    reflection:
      "Inspect the routing events for a single server and compare their timestamps.",
    hint: "Check the number of active workers.",
  },
  unequal: {
    topic: "Weighted scheduling",
    title: "Is equal traffic always fair?",
    body: "One worker needs 40 ms per request. The other needs 120 ms. In the time the slower one takes to finish a request, the faster one can finish three. Smooth weighted round robin spreads each worker’s share across the sequence.",
    key: "Weights of 3 and 1 target three quarters and one quarter of assignments over a full cycle. They do not change service time.",
    question:
      "If these workers take equal turns, which queue is more likely to fill first?",
    answers: ["The 40 ms worker’s queue", "The 120 ms worker’s queue"],
    reflection:
      "Compare assignment counts and queue peaks. Then change only the routing policy.",
    hint: "Check which strategy pays attention to weights.",
  },
  alpha: {
    topic: "Performance challenge",
    title: "Can you meet a latency budget?",
    body: "Latency includes waiting and service time. P95 is the latency at rank ⌈0.95 × completed requests⌉ after sorting from shortest to longest. Rejected requests have no completed latency.",
    key: "Check both the number completed and the latency target. A fast percentile alone can hide rejected work.",
    question:
      "If you give a busy worker more waiting slots, will it process each request faster?",
    answers: [
      "Yes, a larger queue increases speed",
      "No, the service time stays the same",
    ],
    reflection:
      "Check the final throughput and latency together before deciding what to change.",
    hint: "Read the target and compare per-worker service times.",
  },
  reality: {
    topic: "Nginx failure and recovery",
    title: "What happens when a backend stops?",
    body: "Nginx is a reverse proxy. It accepts real HTTP requests and forwards them to a backend. If a connection fails it can retry the other backend. A successful response can hide an upstream failure.",
    key: "Docker runs real services here. Measured latency includes host scheduling, networking and retries. It can change between batches.",
    question: "If B is stopped, can the gateway still return HTTP 200?",
    answers: ["Yes, if A can serve the request", "No, every request must fail"],
    reflection:
      "Compare the identities returned before and during failure. Allow a few seconds for Nginx to retry B after restart.",
    hint: "Check the recovery checklist before each operation.",
  },
};
