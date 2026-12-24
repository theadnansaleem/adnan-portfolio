import type { Metadata } from 'next';
import Link from 'next/link';
import RolePage, { roleMetadata } from '@/components/home/RolePage';
import { roles } from '@/lib/roles';
import { tools } from '@/lib/tools';

export const metadata: Metadata = roleMetadata(roles.foxpro);

export default function VisualFoxProMigrationPage() {
  return (
    <RolePage role={roles.foxpro}>
      <section className="hx-lab">
        <div>
          <p className="hx-cap">Free tools</p>
          <h2>Size it up before you call</h2>
        </div>
        <div className="hx-facts hx-card">
          <ol>
            {Object.values(tools).map((tool) => (
              <li key={tool.path} className="hx-go">
                <strong><Link className="hx-go-link" href={tool.path}>{tool.name}</Link></strong>
                <span>{tool.description}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </RolePage>
  );
}
