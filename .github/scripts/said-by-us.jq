# From GitHub's answer about a PR, keeps the reviews and thread comments of people with access to the repository and of our own
# two bots. A thread with none left goes. For claude-code-review.yml and
# repeated-mistakes.yml in .github/workflows/.
def ours:
  (.authorAssociation | IN("OWNER", "MEMBER", "COLLABORATOR"))
  or (.author.__typename == "Bot" and (.author.login | IN("claude", "github-actions")));

.data.repository.pullRequest
| .reviews.nodes |= map(select(ours))
| .reviewThreads.nodes |= (map(.comments.nodes |= map(select(ours))) | map(select(.comments.nodes != [])))
