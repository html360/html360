import { RequestContext } from "../context";

export async function handlePing({ res }: RequestContext): Promise<void> {
  res.writeHead(204);
  res.end();
}