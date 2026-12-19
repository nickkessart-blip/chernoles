export interface CombatStats {
  maxHealth: number;
  health: number;
  attackDamage: number;
  attackRange: number;
  attackCooldown: number;
  moveSpeed: number;
  armor: number;
}

export interface Combatant {
  stats: CombatStats;
  attackTimer: number;
  alive: boolean;
}

export function createCombatant(stats: CombatStats): Combatant {
  return { stats: { ...stats }, attackTimer: 0, alive: true };
}

export function tickCombatant(unit: Combatant, deltaSeconds: number): void {
  unit.attackTimer = Math.max(0, unit.attackTimer - deltaSeconds);
}

export function canAttack(attacker: Combatant, target: Combatant, distance: number): boolean {
  return attacker.alive && target.alive &&
    attacker.attackTimer <= 0 &&
    distance <= attacker.stats.attackRange;
}

export function dealPhysicalDamage(target: Combatant, rawDamage: number): number {
  if (!target.alive || rawDamage <= 0) return 0;
  const armor = Math.max(0, target.stats.armor);
  const reduced = rawDamage * (100 / (100 + armor));
  const dealt = Math.min(target.stats.health, reduced);
  target.stats.health = Math.max(0, target.stats.health - dealt);
  if (target.stats.health <= 0) target.alive = false;
  return dealt;
}

export function beginAttack(attacker: Combatant): void {
  attacker.attackTimer = attacker.stats.attackCooldown;
}

export function restoreHealth(unit: Combatant): void {
  unit.stats.health = unit.stats.maxHealth;
  unit.alive = true;
  unit.attackTimer = 0;
}
