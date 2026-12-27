import type { Project } from '../dsh/project'

interface Props {
  environments: Project['environments']
}

export function EnvironmentList({ environments }: Props) {
  return (
    <>
      <h2>测试环境</h2>
      {!environments.length && <p>项目还没有可用的环境地址。</p>}
      {environments.map((env) => (
        <div key={env.name} className="row">
          <b>{env.name}</b>
          <span>{env.origin}</span>
        </div>
      ))}
    </>
  )
}
