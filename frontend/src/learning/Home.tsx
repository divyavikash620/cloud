import {
  ArrowRight,
  BookOpen,
  Workflow,
  Container,
  Cloud,
  ArrowUpRight,
  Play,
} from "lucide-react";
import { CloudScene } from "../shared/Illustrations";
import type { Environment } from "../app/environment";
import type { Level } from "./content";
export function Home({
  env,
  resume,
  sample,
}: {
  env: Environment;
  resume?: Level;
  sample: () => void;
}) {
  const learning = resume ?? env.next;
  const path = resume ? "#/mission/" + resume.id : "#/academy";
  return (
    <div className="welcome">
      <section className="hero">
        <div className="pitch">
          <span className="descriptor">
            <Cloud /> Interactive cloud infrastructure lab
          </span>
          <h1>
            Understand the
            <br /> systems behind
            <br /> <em>the cloud.</em>
          </h1>
          <p>
            Learn how requests travel through a system. Route traffic, explore
            queues, and run real servers on your machine.
          </p>
          <div className="row wrap">
            <a className="primary btn" href={path}>
              {resume || (env.count && learning)
                ? "Continue learning"
                : env.count === env.levels.length
                  ? "Review missions"
                  : "Start learning"}{" "}
              <ArrowRight />
            </a>
            <a className="btn" href="#/playground">
              Open playground <ArrowUpRight />
            </a>
          </div>
        </div>
        <CloudScene />
      </section>
      <div className="modes">
        <a href={path}>
          <span className="tile">
            <BookOpen />
          </span>
          <ArrowUpRight />
          <h2>Guided missions</h2>
          <p>
            {learning
              ? (resume ? "Resume · " : env.count ? "Next · " : "Start with ") +
                learning.title
              : "Review Cloud Fundamentals"}
          </p>
          <small>
            {env.count} of {env.levels.length} completed
          </small>
        </a>
        <button onClick={sample}>
          <span className="tile">
            <Workflow />
          </span>
          <ArrowUpRight />
          <h2>Interactive simulation</h2>
          <p>See how two unequal servers handle the same traffic.</p>
          <small>
            <Play /> Explore sample
          </small>
        </button>
        <a href="#/cloudlab">
          <span className="tile">
            <Container />
          </span>
          <ArrowUpRight />
          <h2>Real labs</h2>
          <p>Run Nginx in Docker and test what happens when a server fails.</p>
          <small>
            Open CloudLab <ArrowRight />
          </small>
        </a>
      </div>
    </div>
  );
}
