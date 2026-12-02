import { NextRequest, NextResponse } from "next/server";

function getCandidateWebUrls(request: NextRequest): string[] {
  const configured =
    process.env.MAROS_WEB_URL || process.env.NEXT_PUBLIC_MAROS_WEB_URL;

  if (configured?.trim()) {
    return [configured.trim().replace(/\/+$/, "")];
  }

  // En desarrollo local, maros-admin suele correr en :3000 y maros-web en :3001 (o viceversa).
  // Excluimos el propio puerto del admin para evitar bucles hacia sí mismo.
  const currentPort = request.nextUrl.port || "3000";
  const candidates = ["http://localhost:3001", "http://localhost:3000"].filter(
    (url) => !url.endsWith(`:${currentPort}`)
  );

  return candidates.length > 0 ? candidates : ["http://localhost:3001"];
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const secret =
      process.env.REVALIDATION_SECRET ||
      process.env.NEXT_PUBLIC_REVALIDATION_SECRET ||
      "maros-secret-key";

    const candidates = getCandidateWebUrls(request);
    let lastStatus = 502;
    let lastError = "No se pudo conectar con maros-web para revalidar.";

    for (const baseUrl of candidates) {
      try {
        const res = await fetch(`${baseUrl}/api/revalidate`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-revalidate-secret": secret,
          },
          body: JSON.stringify(body),
          cache: "no-store",
        });

        if (res.ok) {
          const data = await res.json().catch(() => ({ revalidated: true }));
          return NextResponse.json(data, { status: 200 });
        }

        lastStatus = res.status;
        lastError = res.statusText || `HTTP ${res.status}`;
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
      }
    }

    return NextResponse.json(
      { revalidated: false, message: lastError },
      { status: lastStatus }
    );
  } catch (err) {
    return NextResponse.json(
      {
        revalidated: false,
        message: err instanceof Error ? err.message : "Error interno al revalidar",
      },
      { status: 500 }
    );
  }
}
