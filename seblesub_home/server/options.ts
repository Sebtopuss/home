import { BlockList, isIPv4 } from 'node:net';

export interface Cidr { address: string; prefix: number }
export interface Options { networks: Cidr[]; hosts: string[]; ownerPassword: string }

/** Smallest prefix allowed for each private IPv4 range, so a CIDR can never reach the internet. */
function privateMinimum(address: string): number | null {
  const [a, b] = address.split('.').map(Number);
  if (a === 10) return 8;
  if (a === 172 && b >= 16 && b <= 31) return 12;
  if (a === 192 && b === 168) return 16;
  return null;
}

function parseCidr(value: unknown): Cidr {
  if (typeof value !== 'string') throw new Error('allowed_networks entries must be text like 192.168.1.0/24');
  const match = /^(\d{1,3}(?:\.\d{1,3}){3})\/(\d{1,2})$/.exec(value.trim());
  if (!match || !isIPv4(match[1])) throw new Error(`"${value}" is not an IPv4 network like 192.168.1.0/24`);
  const prefix = Number(match[2]);
  const minimum = privateMinimum(match[1]);
  if (minimum === null || prefix < minimum || prefix > 32) {
    throw new Error(`"${value}" must be a private home network (10.x, 172.16–31.x or 192.168.x)`);
  }
  return { address: match[1], prefix };
}

export function loadOptions(raw: unknown): Options {
  const o = (raw ?? {}) as Record<string, unknown>;
  const networks = Array.isArray(o.allowed_networks) ? o.allowed_networks.map(parseCidr) : [];
  if (!networks.length) throw new Error('Set allowed_networks to your home network, e.g. 192.168.1.0/24, before starting.');
  const hosts = Array.isArray(o.allowed_hosts)
    ? o.allowed_hosts.filter((h): h is string => typeof h === 'string' && h.trim() !== '').map(h => h.trim())
    : [];
  if (!hosts.length) throw new Error('Set allowed_hosts to the address phones use, e.g. homeassistant.local:8098.');
  const ownerPassword = typeof o.owner_password === 'string' ? o.owner_password : '';
  if (ownerPassword.length < 8) throw new Error('Set owner_password to at least 8 characters.');
  return { networks, hosts, ownerPassword };
}

export function isAllowedAddress(ip: string, networks: Cidr[]): boolean {
  const address = (ip || '').replace(/^::ffff:/, '');
  if (!isIPv4(address)) return false;
  const list = new BlockList();
  for (const n of networks) list.addSubnet(n.address, n.prefix, 'ipv4');
  return list.check(address, 'ipv4');
}
