// A Google Maps link for a branch. Uses the saved location if there is one, or else the address.
export function mapLink(b: {
  lat?: number | null;
  lng?: number | null;
  address?: string | null;
  name: string;
  city: string;
}) {
  const q =
    b.lat != null && b.lng != null ? `${b.lat},${b.lng}` : [b.address, b.name, b.city].filter(Boolean).join(", ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}
