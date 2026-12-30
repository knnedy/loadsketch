// Stands in for the email service: keeps what it is sent, and gives back what one address got.
import { createServer } from "node:http";

const kept = [];

createServer(async (request, response) => {
  response.setHeader("content-type", "application/json");
  if (request.method === "POST") {
    let body = "";
    for await (const part of request) body += part;
    kept.push(JSON.parse(body));
    response.end("{}");
    return;
  }
  const to = new URL(request.url, "http://localhost").searchParams.get("to");
  response.end(JSON.stringify(kept.filter((email) => email.to === to)));
}).listen(Number(process.env.PORT));
