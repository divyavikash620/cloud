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
  conditions: { labRecovered?: boolean };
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
  "incident-failure": {
    topic: "Physical outages",
    title: "Who knows that B is down?",
    body: "A physical crash stops service and loses the waiting queue. Without probes the router still offers B its turn. An assignment to that server fails immediately. A full queue on a working server would instead reject the request.",
    key: "Only an observation changes eligibility. This simulation makes one routing decision per request and never retries.",
    question: "B fails at 70 ms. Which requests can still reach its route?",
    answers: [
      "B keeps its turns at 120 and 200 ms",
      "Only A receives traffic until 210 ms",
    ],
    reflection:
      "Check assignment events during the outage against the actual state of B.",
    hint: "Compare physical changes with routing decisions in Event trace.",
  },
  "incident-detection": {
    topic: "Probe timing",
    title: "How long does detection take?",
    body: "A periodic probe samples the physical server directly. Each failure adds to a consecutive streak. A passing probe clears that streak. Reaching the failure threshold excludes the worker from future routing.",
    key: "Probes here are idealized and instantaneous. A short outage can begin and end between probes.",
    question:
      "With 20 ms probes and two failures required, when would a crash at 70 ms be detected?",
    answers: ["At 80 ms", "At 100 ms"],
    reflection:
      "Count the probe instants after 70 ms. Then try changing the threshold.",
    hint: "Look for the Excluded and Re-admitted markers.",
  },
  "incident-routing": {
    topic: "Outstanding work",
    title: "Which worker is free?",
    body: "A finishes in 10 ms. B takes 100 ms. Neither has waiting slots. Least outstanding requests counts each active request plus every waiter. The lowest count wins, with ties broken by server order.",
    key: "Outstanding work counts requests. It cannot predict service duration, and an empty failed server may still look appealing before detection.",
    question: "Two requests arrive together at zero. Who is idle at 20 ms?",
    answers: ["A only", "Both workers"],
    reflection:
      "Compare the service intervals on A and B before choosing the next target.",
    hint: "Select the policy that counts unfinished requests.",
  },
  "incident-surge": {
    topic: "Buffering a burst",
    title: "Can deeper queues speed up a worker?",
    body: "Eight requests arrive together. Two workers can start one each. Without space to wait, the remaining assignments are rejected. A waiting slot saves an arrival but extends its latency.",
    key: "Each worker still finishes only one request per 20 ms. Look at the successful count alongside P95.",
    question: "How many waiting slots in total does the burst need?",
    answers: [
      "Six, when assignments are balanced",
      "Eight, because active work occupies a slot",
    ],
    reflection:
      "Subtract the requests that can start immediately. Inspect both queue peaks.",
    hint: "Split the waiting requests evenly between A and B.",
  },
  "incident-recovery": {
    topic: "Re-admission",
    title: "When is a recovered server useful again?",
    body: "A server can be up while still excluded. Here the router needs five consecutive successes after B recovers at 210 ms. A new failure resets the streak.",
    key: "Physical recovery and observed eligibility are separate events. Check when the router next assigns work to B.",
    question:
      "B returns at 210 ms. With 20 ms probes and two successes required, when can B receive traffic?",
    answers: ["At 210 ms", "At 240 ms"],
    reflection:
      "Find the first two probe instants after 210 ms. At a tie, probes precede arrivals.",
    hint: "Use the recovery threshold to reduce the wait after B returns.",
  },
  "incident-finale": {
    topic: "Incident investigation",
    title: "Can a green response hide a failure?",
    body: "First protect a burst against B’s outage in the simulator. Then reproduce a failure in the balance lab. Nginx uses passive upstream failure handling and can retry a failed connection. A final HTTP 200 from A may hide that failure.",
    key: "Simulated probes use virtual time. Real HTTP samples show what reached the client. They do not reveal how many upstream attempts occurred.",
    question: "Does a lower P95 prove a repair worked?",
    answers: [
      "Yes, lower always means healthier",
      "No, failed requests can disappear from latency statistics",
    ],
    reflection:
      "Check total completions, losses, rejections and B’s recovery before comparing latency.",
    hint: "Protect the three arrivals at 80 ms, then collect all three measured phases in CloudLab.",
  },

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
