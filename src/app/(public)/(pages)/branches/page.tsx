import { publicData } from "../../data";
import { CityDrawings } from "../../drawings";
import { mapLink } from "../../map-link";
import { Head } from "../../parts";
import { BranchList } from "./branch-list";

export const metadata = { title: "Our branches" };

export default async function PublicBranches({ searchParams }: { searchParams: Promise<{ city?: string }> }) {
  const { list, branches, cities } = await publicData();
  if (!list) return <Head title="This page is not open now" text="Please call your branch." />;
  const { city } = await searchParams;
  const picked = cities.find((c) => c.code === city)?.code ?? "";
  return (
    <>
      <CityDrawings codes={cities.map((c) => c.code)} />
      <BranchList
        key={picked}
        city={picked}
        cities={cities.map((c) => ({ code: c.code, name: c.name }))}
        branches={branches.map((b) => ({ ...b, map: mapLink({ ...b, city: b.city.name }) }))}
      />
    </>
  );
}
