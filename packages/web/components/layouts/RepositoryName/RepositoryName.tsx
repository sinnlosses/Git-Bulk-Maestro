export interface RepositoryNameProps {
  /** `repositoryPath()` の値(`<namespace>/<name>`)。 */
  path: string
  /** リポジトリのページ。渡すと名前が新しいタブで開くリンクになる。 */
  href?: string | undefined
}

/**
 * 一覧のリポジトリ名。Namespace はどの行も同じなので淡くし、リポジトリ名だけが目に入るようにする。
 * 狭い画面では Namespace を省く(ヘッダーの Namespace の切り替えに出ているため)。
 */
export function RepositoryName({ path, href }: RepositoryNameProps) {
  const slash = path.lastIndexOf("/")
  const namespace = slash === -1 ? "" : path.slice(0, slash + 1)
  const name = slash === -1 ? path : path.slice(slash + 1)

  const label = (
    <>
      {namespace !== "" && (
        <span className="text-muted-foreground max-sm:hidden">{namespace}</span>
      )}
      <span>{name}</span>
    </>
  )

  if (href === undefined) {
    return <span className="font-mono text-[13px]">{label}</span>
  }
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="font-mono text-[13px] hover:underline"
    >
      {label}
    </a>
  )
}
