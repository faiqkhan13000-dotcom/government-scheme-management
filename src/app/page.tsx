import { prisma } from "@/lib/prisma";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const schemes = await prisma.scheme.findMany({
    where: { isArchived: false },
    orderBy: { code: "asc" },
    include: {
      _count: {
        select: {
          financialEntries: true,
          milestones: true,
          pendingActivities: true,
          approvals: true,
          procurements: true,
          documents: true,
        },
      },
    },
  });

  const userCount = await prisma.user.count();

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <header className="mb-8 flex flex-col gap-2 border-b pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
            Phase 1 Foundation
          </p>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Government Schemes Monitoring System
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            PostgreSQL + Prisma schema initialized and seeded. Currency unit:{" "}
            <span className="font-medium text-foreground">PKR (Millions)</span>
          </p>
        </div>
        <Badge variant="outline" className="w-fit px-3 py-1 text-xs">
          DB Connected • {schemes.length} Schemes • {userCount} Users
        </Badge>
      </header>

      <section aria-label="Seeded development schemes">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Seeded Development Schemes</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Code</TableHead>
                    <TableHead>Scheme Title</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Approved Cost (PKR M)</TableHead>
                    <TableHead className="text-right">Milestones</TableHead>
                    <TableHead className="text-right">Pending Items</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {schemes.map((scheme) => (
                    <TableRow key={scheme.id}>
                      <TableCell className="font-mono text-xs font-medium">
                        {scheme.code}
                      </TableCell>
                      <TableCell className="font-medium">{scheme.title}</TableCell>
                      <TableCell className="text-muted-foreground">
                        {scheme.category}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary">{scheme.status}</Badge>
                      </TableCell>
                      <TableCell className="text-right font-mono">
                        {Number(scheme.approvedCost).toFixed(2)}
                      </TableCell>
                      <TableCell className="text-right">
                        {scheme._count.milestones}
                      </TableCell>
                      <TableCell className="text-right">
                        {scheme._count.pendingActivities}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </section>
    </main>
  );
}
