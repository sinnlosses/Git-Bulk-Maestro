export interface RepositoryNameProps {
  /** `repositoryPath()` の値(`<namespace>/<name>`)。 */
  path: string
}

/**
 * 一覧のリポジトリ名。Namespace はどの行も同じなので淡くし、リポジトリ名だけが目に入るようにする。
 * 狭い画面では Namespace を省く(ヘッダーの Namespace の切り替えに出ているため)。
 */
export function RepositoryName({ path }: RepositoryNameProps) {
  const slash = path.lastIndexOf("/")
  const namespace = slash === -1 ? "" : path.slice(0, slash + 1)
  const name = slash === -1 ? path : path.slice(slash + 1)

  return (
    <span className="font-mono text-[13px]">
      {namespace !== "" && (
        <span className="text-muted-foreground max-sm:hidden">{namespace}</span>
      )}
      <span>{name}</span>
    </span>
  )
}
