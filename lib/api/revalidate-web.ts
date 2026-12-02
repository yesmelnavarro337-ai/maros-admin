/**
 * Envía una petición de revalidación a maros-web para purgar la caché de Next.js
 * cuando se realizan cambios administrativos en categorías o productos.
 *
 * En el navegador llama al proxy server-side `/api/revalidate` del propio maros-admin
 * (mismo origen, sin problemas de CORS ni exposición de secretos).
 */
export async function revalidateWeb(options: { tag?: string; path?: string }): Promise<boolean> {
  try {
    if (typeof window !== "undefined") {
      const res = await fetch("/api/revalidate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(options),
      });

      if (!res.ok) {
        console.warn("No se pudo revalidar la caché en maros-web:", res.status, res.statusText);
        return false;
      }
      return true;
    }

    const webUrl =
      (process.env.MAROS_WEB_URL || process.env.NEXT_PUBLIC_MAROS_WEB_URL || "http://localhost:3001").replace(
        /\/+$/,
        ""
      );
    const secret =
      process.env.REVALIDATION_SECRET ||
      process.env.NEXT_PUBLIC_REVALIDATION_SECRET ||
      "maros-secret-key";

    const res = await fetch(`${webUrl}/api/revalidate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-revalidate-secret": secret,
      },
      body: JSON.stringify(options),
      cache: "no-store",
    });

    if (!res.ok) {
      console.warn("No se pudo revalidar la caché en maros-web:", res.status, res.statusText);
      return false;
    }
    return true;
  } catch (err) {
    console.warn("Excepción al intentar revalidar maros-web:", err);
    return false;
  }
}
