export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export async function sendApiRequest<ResponseData>(path: string, options: RequestInit = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    // pour envoyer le cookie de session au back
    credentials: "include",
    headers: { "Content-Type": "application/json", ...options.headers },
  }).catch(() => {
    throw new Error("Serveur injoignable, réessaie plus tard");
  });

  // pas de body sur un 204
  const responseData = await response.json().catch(() => null);
  if (!response.ok) {
    // erreurs de saisie : le detail est dans issues
    throw new Error(responseData?.issues?.[0]?.message ?? responseData?.error ?? "Une erreur est survenue");
  }

  return responseData as ResponseData;
}
