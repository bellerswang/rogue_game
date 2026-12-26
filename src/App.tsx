import { useEffect, useMemo, useState } from 'react'
import { GENES_BY_ID, SPECIES, getGene, getSkill } from './data'
import {
  applyCatchReward,
  applyExtractReward,
  applyHybridReward,
  createNewRun,
  finishBattleDefeat,
  finishBattleVictory,
  getCurrentIntent,
  loadRun,
  restartRun,
  rollCatchOffer,
  rollExtractGene,
  saveRun,
  skillRelation,
  startRunWithSquad,
  takeTurn,
} from './engine'
import { advanceAfterReward } from './engine/run'
import type { Pet, RewardKind, RunState } from './types/game'
import { CATEGORY_LABEL, TRIGGER_LABEL, hpPct, petCombatLine, shieldPct, statusText, tierText } from './ui/helpers'

type InspectTarget =
  | { kind: 'pet'; pet: Pet }
  | { kind: 'gene'; geneId: string }
  | { kind: 'enemy' }

export default function App() {
  const [run, setRun] = useState<RunState>(() => loadRun() ?? createNewRun())
  const [inspect, setInspect] = useState<InspectTarget | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    saveRun(run)
  }, [run])

  const battle = run.battle
  const intent = battle ? getCurrentIntent(battle) : null
  const active = battle ? battle.squad[battle.activeIndex] : null

  const floaters = useMemo(() => {
    if (!battle) return []
    return battle.events
      .filter((e) => e.type === 'damage' || e.type === 'heal' || e.type === 'shield')
      .slice(-4)
  }, [battle])

  function update(next: RunState) {
    setRun(next)
  }

  function handleAction(action: { type: 'skill'; skillId: string } | { type: 'switch'; index: number }) {
    if (!run.battle || run.battle.result !== 'ongoing' || busy) return
    try {
      setBusy(true)
      const nextBattle = takeTurn(run.battle, action)
      const withBattle = { ...run, battle: nextBattle, squad: nextBattle.squad, activeIndex: nextBattle.activeIndex }
      if (nextBattle.result === 'victory') {
        window.setTimeout(() => {
          update(finishBattleVictory(withBattle))
          setBusy(false)
        }, 650)
        setRun(withBattle)
        return
      }
      if (nextBattle.result === 'defeat') {
        window.setTimeout(() => {
          update(finishBattleDefeat(withBattle))
          setBusy(false)
        }, 650)
        setRun(withBattle)
        return
      }
      update(withBattle)
      window.setTimeout(() => setBusy(false), 280)
    } catch (error) {
      setBusy(false)
      setRun({
        ...run,
        battle: run.battle
          ? { ...run.battle, lastFeedback: error instanceof Error ? error.message : '无法行动' }
          : run.battle,
      })
    }
  }

  return (
    <div className="app-shell">
      <div className="phone">
        {run.phase === 'title' && (
          <TitleScreen
            hasSave={Boolean(run.squad.length)}
            onStart={() => update({ ...restartRun(), phase: 'starter' })}
            onContinue={() => {
              const saved = loadRun()
              if (saved) update(saved)
            }}
          />
        )}
        {run.phase === 'starter' && (
          <StarterScreen
            selected={run.selectedStarterIds}
            onToggle={(id) => {
              const selected = run.selectedStarterIds.includes(id)
                ? run.selectedStarterIds.filter((x) => x !== id)
                : run.selectedStarterIds.length < 3
                  ? [...run.selectedStarterIds, id]
                  : run.selectedStarterIds
              update({ ...run, selectedStarterIds: selected })
            }}
            onConfirm={() => update(startRunWithSquad(run.selectedStarterIds))}
          />
        )}
        {run.phase === 'battle' && battle && active && intent && (
          <section className="screen battle">
            <div className="stage-bar">
              <span>关卡 {run.stage}/6</span>
              <span>{battle.enemy.tier === 'boss' ? '首领战' : battle.enemy.tier === 'elite' ? '精英战' : '遭遇战'}</span>
            </div>
            <article
              className={`enemy-card ${battle.events.some((e) => e.type === 'damage' && e.target === 'enemy') ? 'hit' : ''}`}
              onClick={() => setInspect({ kind: 'enemy' })}
            >
              <div className="spread">
                <div className="row">
                  <div className="emoji">{battle.enemy.emoji}</div>
                  <div>
                    <strong>{battle.enemy.name}</strong>
                    <div className="small muted">HP {battle.enemy.hp}/{battle.enemy.maxHp} · 盾 {battle.enemy.shield}</div>
                  </div>
                </div>
                <span className={`badge ${battle.enemy.element}`}>{elementName(battle.enemy.element)}</span>
              </div>
              <div className="bar hp"><span style={{ width: `${hpPct(battle.enemy.hp, battle.enemy.maxHp)}%` }} /></div>
              <div className="bar shield"><span style={{ width: `${shieldPct(battle.enemy.shield, battle.enemy.maxHp)}%` }} /></div>
              <div className="chips">
                {battle.enemy.geneIds.map((id) => (
                  <button key={id} className={`chip ${getGene(id).category}`} onClick={(e) => { e.stopPropagation(); setInspect({ kind: 'gene', geneId: id }) }}>
                    {getGene(id).name}
                  </button>
                ))}
              </div>
              <div className="small muted status-line">{statusText(battle.enemy.statuses) || '状态：无'}</div>
              <div className="intent">
                <div className="tiny muted">下回合意图</div>
                <strong>{intent.name}</strong>
                <div className="small">{intent.desc}</div>
              </div>
            </article>

            <div className="feedback panel">
              <div className="floaters">
                {floaters.map((event, i) => (
                  <div
                    key={`${battle.turn}-${i}-${event.type}`}
                    className={`floater ${event.type === 'damage' ? event.relation : event.type}`}
                  >
                    {event.type === 'damage' && `${event.target === 'enemy' ? '敌' : '我'} ${event.relation === 'super' ? '克制 ×1.5!' : event.relation === 'resist' ? '抵抗 ×0.7' : ''} -${event.amount}`}
                    {event.type === 'heal' && `回复 +${event.amount}`}
                    {event.type === 'shield' && `护盾 +${event.amount}`}
                  </div>
                ))}
              </div>
              <div>{battle.lastFeedback}</div>
            </div>

            <div className="battle-bottom">
            <div className="bench">
              {battle.squad.map((pet, index) => (
                <button
                  key={pet.uid}
                  className={`pet-card ${index === battle.activeIndex ? 'active' : ''} ${pet.fainted ? 'fainted' : ''} ${battle.events.some((e) => e.type === 'damage' && e.target === 'player') && index === battle.activeIndex ? 'hit' : ''}`}
                  onClick={() => {
                    if (index === battle.activeIndex) setInspect({ kind: 'pet', pet })
                    else handleAction({ type: 'switch', index })
                  }}
                >
                  <div className="spread">
                    <span className="emoji" style={{ fontSize: index === battle.activeIndex ? 28 : 22 }}>{pet.emoji}</span>
                    <span className={`badge ${pet.element}`}>{elementName(pet.element)}</span>
                  </div>
                  <strong className="small">{pet.name}</strong>
                  <div className="tiny muted">HP {pet.hp}/{pet.maxHp} · 盾 {pet.shield}</div>
                  <div className="tiny muted status-line">{statusText(pet.statuses) || ' '}</div>
                  <div className="bar hp"><span style={{ width: `${hpPct(pet.hp, pet.maxHp)}%` }} /></div>
                  <div className="chips">
                    {pet.geneIds.map((id) => (
                      <span
                        key={id}
                        className={`chip ${getGene(id).category}`}
                        onClick={(e) => {
                          e.stopPropagation()
                          setInspect({ kind: 'gene', geneId: id })
                        }}
                      >
                        {getGene(id).name}
                      </span>
                    ))}
                  </div>
                </button>
              ))}
            </div>

            <div className="skills">
              {active.skillIds.map((skillId) => {
                const skill = getSkill(skillId)
                const cd = active.cooldowns[skillId] ?? 0
                const relation = skill.target === 'enemy' ? skillRelation(skill, battle.enemy.element) : 'neutral'
                return (
                  <button
                    key={skillId}
                    className={`skill-btn ${skill.element}`}
                    disabled={busy || cd > 0 || battle.result !== 'ongoing'}
                    onClick={() => handleAction({ type: 'skill', skillId })}
                  >
                    {cd > 0 && <span className="cd">CD {cd}</span>}
                    <div className="small">{skill.name}</div>
                    {skill.target === 'enemy' && relation !== 'neutral' && (
                      <div className={`rel ${relation}`}>{relation === 'super' ? '克制 ×1.5' : '抵抗 ×0.7'}</div>
                    )}
                    <div className="tiny">{skill.type === 'basic' ? '普攻' : '策略技'}</div>
                  </button>
                )
              })}
            </div>
            </div>
          </section>
        )}
        {run.phase === 'reward' && run.reward && (
          <RewardScreen
            run={run}
            onChange={update}
            onInspectGene={(geneId) => setInspect({ kind: 'gene', geneId })}
            onInspectPet={(pet) => setInspect({ kind: 'pet', pet })}
          />
        )}
        {(run.phase === 'victory' || run.phase === 'defeat') && (
          <SummaryScreen
            victory={run.phase === 'victory'}
            run={run}
            onRestart={() => update(restartRun())}
          />
        )}
        {inspect && (
          <InspectModal
            run={run}
            target={inspect}
            onClose={() => setInspect(null)}
            onInspectGene={(geneId) => setInspect({ kind: 'gene', geneId })}
          />
        )}
      </div>
    </div>
  )
}

function elementName(element: Pet['element']) {
  return { fire: '火', grass: '草', water: '水', electric: '电' }[element]
}

function TitleScreen({
  hasSave,
  onStart,
  onContinue,
}: {
  hasSave: boolean
  onStart: () => void
  onContinue: () => void
}) {
  return (
    <section className="screen">
      <div className="brand">
        <div className="emoji">🧬</div>
        <h1>基因变异肉鸽</h1>
        <p>三宠轮换 · 属性克制 · 基因移植<br />六连战，活到奇美拉面前。</p>
      </div>
      <div className="stack">
        <button className="btn" onClick={onStart}>开始新对局</button>
        {hasSave && <button className="btn secondary" onClick={onContinue}>继续当前进度</button>}
      </div>
    </section>
  )
}

function StarterScreen({
  selected,
  onToggle,
  onConfirm,
}: {
  selected: string[]
  onToggle: (id: string) => void
  onConfirm: () => void
}) {
  return (
    <section className="screen">
      <h2 style={{ margin: '8px 0 0' }}>选择三只出战宠物</h2>
      <p className="small muted">属性循环：火克草，草克水，水克电，电克火。</p>
      <div className="starter-grid">
        {SPECIES.map((species) => (
          <button
            key={species.id}
            className={`pick ${selected.includes(species.id) ? 'selected' : ''}`}
            onClick={() => onToggle(species.id)}
          >
            <div className="spread">
              <span className="emoji">{species.emoji}</span>
              <span className={`badge ${species.element}`}>{elementName(species.element)}</span>
            </div>
            <strong>{species.name}</strong>
            <div className="tiny muted">HP {species.baseStats.hp} / 攻 {species.baseStats.atk} / 速 {species.baseStats.spd}</div>
            <div className="tiny">{species.desc}</div>
          </button>
        ))}
      </div>
      <button className="btn" disabled={selected.length !== 3} onClick={onConfirm}>
        确认出战（{selected.length}/3）
      </button>
    </section>
  )
}

function RewardScreen({
  run,
  onChange,
  onInspectGene,
  onInspectPet,
}: {
  run: RunState
  onChange: (run: RunState) => void
  onInspectGene: (geneId: string) => void
  onInspectPet: (pet: Pet) => void
}) {
  const reward = run.reward!
  const boxes: { kind: RewardKind; title: string; hint: string }[] = [
    { kind: 'catch', title: '抓新宠', hint: '盲盒捕获' },
    { kind: 'extract', title: '基因抽取', hint: '移植敌方基因' },
    { kind: 'hybrid', title: '杂交变异', hint: '双宠融合强化' },
  ]

  function choose(kind: RewardKind) {
    if (reward.kind) return
    const next = { ...reward, kind, flipped: true }
    if (kind === 'catch') next.catchOffer = rollCatchOffer()
    if (kind === 'extract' && run.stage >= 1) {
      const enemyId = ['', 'en_spark_bug', 'en_moss_golem', 'en_venom_hydra', 'en_flame_hound', 'en_frost_knight', 'en_aegis_chimera'][run.stage]
      next.extractGeneId = rollExtractGene(enemyId)
    }
    onChange({ ...run, reward: next })
    if (kind === 'catch') {
      window.setTimeout(() => {
        onChange({
          ...run,
          reward: { ...next, catchOffer: next.catchOffer ? { ...next.catchOffer, revealed: true } : null },
        })
      }, 560)
    }
  }

  return (
    <section className="screen">
      <h2 style={{ margin: '8px 0 0' }}>战后盲盒</h2>
      <p className="small muted">第 {run.stage} 战胜利。三选一，翻开命运。</p>
      <div className="boxes">
        {boxes.map((box) => (
          <button
            key={box.kind}
            className={`box ${reward.kind === box.kind && reward.flipped ? 'flipped' : ''}`}
            onClick={() => choose(box.kind)}
            disabled={Boolean(reward.kind) && reward.kind !== box.kind}
          >
            <div className="box-inner">
              <div className="face">{box.title}<div className="tiny muted">{box.hint}</div></div>
              <div className="face back">{box.title}<div className="tiny muted">已翻开</div></div>
            </div>
          </button>
        ))}
      </div>

      {reward.kind === 'catch' && reward.catchOffer?.revealed && (
        <div className="panel stack">
          <button className="pick" onClick={() => onInspectPet(reward.catchOffer!.pet)}>
            <div className="spread">
              <span className="emoji">{reward.catchOffer.pet.emoji}</span>
              <span>{tierText(reward.catchOffer.pet.tier)}</span>
            </div>
            <strong>{reward.catchOffer.pet.name}</strong>
            <div className="small muted">{petCombatLine(reward.catchOffer.pet, true)}</div>
          </button>
          {run.squad.length < 3 ? (
            <button className="btn" onClick={() => onChange(advanceAfterReward(run, applyCatchReward(run.squad, reward.catchOffer!.pet)))}>
              招募入队
            </button>
          ) : (
            <>
              <div className="small">选择一只替换，或放弃捕获</div>
              {run.squad.map((pet) => (
                <button
                  key={pet.uid}
                  className="btn secondary"
                  onClick={() => onChange(advanceAfterReward(run, applyCatchReward(run.squad, reward.catchOffer!.pet, pet.uid)))}
                >
                  替换 {pet.name}
                </button>
              ))}
            </>
          )}
          <button className="btn ghost" onClick={() => onChange(advanceAfterReward(run, run.squad))}>放弃并继续</button>
        </div>
      )}

      {reward.kind === 'extract' && reward.extractGeneId && (
        <div className="panel stack">
          <button className="chip" onClick={() => onInspectGene(reward.extractGeneId!)}>
            抽到基因：{getGene(reward.extractGeneId).name}
          </button>
          <p className="small">{getGene(reward.extractGeneId).desc}</p>
          {run.squad.map((pet) => (
            <button
              key={pet.uid}
              className="btn secondary"
              onClick={() => onChange(advanceAfterReward(run, applyExtractReward(run.squad, pet.uid, reward.extractGeneId!)))}
            >
              移植给 {pet.name}
            </button>
          ))}
        </div>
      )}

      {reward.kind === 'hybrid' && (
        <HybridPanel run={run} onChange={onChange} />
      )}
    </section>
  )
}

function HybridPanel({ run, onChange }: { run: RunState; onChange: (run: RunState) => void }) {
  const reward = run.reward!
  const [picked, setPicked] = useState<string[]>([])
  return (
    <div className="panel stack">
      <div className="small">选择两只宠物进行杂交变异</div>
      {run.squad.map((pet) => (
        <button
          key={pet.uid}
          className={`pick ${picked.includes(pet.uid) ? 'selected' : ''}`}
          onClick={() => {
            setPicked((prev) =>
              prev.includes(pet.uid) ? prev.filter((id) => id !== pet.uid) : prev.length < 2 ? [...prev, pet.uid] : prev,
            )
          }}
        >
          {pet.emoji} {pet.name}
        </button>
      ))}
      <button
        className="btn"
        disabled={picked.length !== 2}
        onClick={() => {
          const result = applyHybridReward(run.squad, picked[0], picked[1])
          onChange({
            ...run,
            reward: { ...reward, hybridGeneId: result.geneId, hybridFromUid: picked[0], hybridToUid: picked[1] },
            squad: result.squad,
          })
        }}
      >
        开始杂交
      </button>
      {reward.hybridGeneId && (
        <>
          <p className="small">
            {reward.hybridGeneId
              ? `${run.squad.find((p) => p.uid === reward.hybridFromUid)?.name ?? '供体'} 与 ${run.squad.find((p) => p.uid === reward.hybridToUid)?.name ?? '受体'} 完成杂交：${GENES_BY_ID[reward.hybridGeneId].name} 已移植，双方攻击 +1、生命 +3。`
              : ''}
          </p>
          <button className="btn" onClick={() => onChange(advanceAfterReward(run, run.squad))}>继续下一战</button>
        </>
      )}
    </div>
  )
}

function SummaryScreen({
  victory,
  run,
  onRestart,
}: {
  victory: boolean
  run: RunState
  onRestart: () => void
}) {
  return (
    <section className="screen">
      <div className="brand">
        <div className="emoji">{victory ? '🏆' : '💀'}</div>
        <h1>{victory ? '胜利' : '战败'}</h1>
        <p>
          {victory
            ? `你打穿了 6 连战，击败圣盾奇美拉。`
            : `小队在第 ${run.stage} 战倒下。基因还在，再来一局。`}
        </p>
      </div>
      <div className="panel">
        {run.squad.map((pet) => (
          <div key={pet.uid} className="spread" style={{ marginBottom: 8 }}>
            <span>{pet.emoji} {pet.name}</span>
            <span className="small muted">HP {pet.hp}/{pet.maxHp}</span>
          </div>
        ))}
      </div>
      <button className="btn" onClick={onRestart}>再来一局</button>
    </section>
  )
}

function InspectModal({
  run,
  target,
  onClose,
  onInspectGene,
}: {
  run: RunState
  target: InspectTarget
  onClose: () => void
  onInspectGene: (geneId: string) => void
}) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        {target.kind === 'gene' && (
          <>
            <h3 style={{ marginTop: 0 }}>{getGene(target.geneId).name}</h3>
            <p className="small muted">{CATEGORY_LABEL[getGene(target.geneId).category]} · {TRIGGER_LABEL[getGene(target.geneId).trigger]}</p>
            <p>{getGene(target.geneId).desc}</p>
          </>
        )}
        {target.kind === 'pet' && (
          <>
            <h3 style={{ marginTop: 0 }}>{target.pet.emoji} {target.pet.name}</h3>
            <p className="small muted">{tierText(target.pet.tier)} · {petCombatLine(target.pet, true)}</p>
            <p>{target.pet.desc}</p>
            <div className="chips">
              {target.pet.geneIds.map((id) => (
                <button key={id} className={`chip ${getGene(id).category}`} onClick={() => onInspectGene(id)}>
                  {getGene(id).name}
                </button>
              ))}
            </div>
            <div className="stack">
              {target.pet.skillIds.map((id) => (
                <div key={id} className="small">{getSkill(id).name}：{getSkill(id).desc}</div>
              ))}
            </div>
          </>
        )}
        {target.kind === 'enemy' && run.battle && (
          <>
            <h3 style={{ marginTop: 0 }}>{run.battle.enemy.emoji} {run.battle.enemy.name}</h3>
            <p>{run.battle.enemy.mechanicNote}</p>
            <div className="chips">
              {run.battle.enemy.geneIds.map((id) => (
                <button key={id} className={`chip ${getGene(id).category}`} onClick={() => onInspectGene(id)}>
                  {getGene(id).name}
                </button>
              ))}
            </div>
          </>
        )}
        <button className="btn secondary" style={{ width: '100%', marginTop: 12 }} onClick={onClose}>关闭</button>
      </div>
    </div>
  )
}
