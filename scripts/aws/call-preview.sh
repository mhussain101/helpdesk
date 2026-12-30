# Has AWS list what changes if Amazon calls another preview about incoming emails and bounces, without changing anything
# (docs/runbooks/189-amazon-receiving.md). The owner runs it: the address ends with Vercel's secret for getting past the previews'
# sign-in, so this copies it from the address there is now, and never shows it.
# Usage: PREVIEW=<the preview's branch address> REGION=<Amazon's name for the region> bash scripts/aws/call-preview.sh
set -euo pipefail

# Only our own project's previews: any other address would be handed the secret.
[[ "${PREVIEW:-}" =~ ^helpdesk-git-[a-z0-9-]+-m1-09fa\.vercel\.app$ ]] || { echo "PREVIEW must be the preview's branch address: helpdesk-git-…-m1-09fa.vercel.app" >&2; exit 1; }
[[ "${REGION:-}" =~ ^[a-z]+-[a-z]+-[0-9]$ ]] || { echo "REGION must be Amazon's name for the region, as in the guide" >&2; exit 1; }
aws=(aws --profile helpdesk --region "$REGION")

topic=$("${aws[@]}" sns list-topics --query "Topics[?ends_with(TopicArn, ':chatnow-incoming-email')].TopicArn" --output text)
[[ "$topic" == arn:* ]] || { echo "The stack isn't in $REGION" >&2; exit 1; }
now=$("${aws[@]}" sns list-subscriptions-by-topic --topic-arn "$topic" --query "Subscriptions[0].Endpoint" --output text)
[[ "$now" == https://*/api/email/webhook* ]] || { echo "Amazon calls no address yet that this can start from" >&2; exit 1; }

name="call-preview-$(date +%Y%m%d-%H%M%S)"
"${aws[@]}" cloudformation create-change-set --stack-name chatnow-receiving --change-set-name "$name" \
  --use-previous-template \
  --parameters "ParameterKey=WebhookUrl,ParameterValue=https://$PREVIEW/${now#https://*/}" \
  --query "'Listed'" --output text
echo "Nothing has changed yet. Tell Claude: the list for $REGION is $name. In it Amazon calls $PREVIEW"
