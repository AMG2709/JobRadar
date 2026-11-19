// Liveness only: no database, session, API keys or paid provider requests.
export const dynamic = "force-dynamic";
export function GET() {
  return Response.json({ok:true},{headers:{"Cache-Control":"no-store"}});
}
