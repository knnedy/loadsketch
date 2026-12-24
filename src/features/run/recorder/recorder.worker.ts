import { createJobs, type Job } from "./jobs";

const work = createJobs((answer) => postMessage(answer));

addEventListener("message", ({ data }: MessageEvent<Job>) => void work(data));
