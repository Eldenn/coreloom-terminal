# coreloom-uml:begin · managed block, edits inside it are replaced on the next pull
# Firewall of the development container: outgoing traffic is refused, except DNS to the
# container's resolvers, the loopback interface and the hosts below. It runs as root each time
# the container starts, from the root-owned copy made when the container is created
# (/usr/local/sbin/init-firewall.sh): rebuild the container after changing this file.
# To let more hosts through (a private registry), add a line ABOVE this
# block, where a pull leaves it alone:
#   EXTRA_ALLOWED_DOMAINS="registry.example.com"
set -euo pipefail

ALLOWED_DOMAINS="registry.npmjs.org mcp.context7.com api.anthropic.com platform.claude.com"
ALLOW_GITHUB=1
SANDBOX_USER=node
INSTANCE_HOST="host.docker.internal"
INSTANCE_PORT=3333

fail() {
  echo "ERROR: $*" >&2
  exit 1
}

[ "$(id -u)" -eq 0 ] || fail "the firewall must be set up as root"

# The new list is built next to the one in use, and takes its place in one step: running this
# again (to refresh addresses that changed) never opens the network.
ipset create -exist allowed-hosts hash:net
ipset destroy allowed-hosts-next 2>/dev/null || true
ipset create allowed-hosts-next hash:net

for domain in $ALLOWED_DOMAINS ${EXTRA_ALLOWED_DOMAINS:-}; do
  [[ "$domain" =~ ^[A-Za-z0-9.-]+$ ]] || fail "not a host name: $domain"
  addresses=$(getent ahostsv4 "$domain" | awk '{ print $1 }' | sort -u || true)
  [ -n "$addresses" ] || fail "could not resolve $domain"
  for address in $addresses; do
    ipset add -exist allowed-hosts-next "$address"
  done
done

if [ "$ALLOW_GITHUB" = 1 ]; then
  ranges=$(curl -fsS --connect-timeout 10 https://api.github.com/meta |
    jq -r '(.web + .api + .git)[]' |
    grep -E '^[0-9]{1,3}(\.[0-9]{1,3}){3}/[0-9]{1,2}$') ||
    fail "could not read GitHub's address ranges"
  for range in $ranges; do
    ipset add -exist allowed-hosts-next "$range"
  done
fi

# SSH would let a push go around the token gh and Git get here: port 22 is refused to every host,
# those of EXTRA_ALLOWED_DOMAINS included, and so is ssh.github.com, which serves SSH on port 443.
ssh_addresses=$(getent ahostsv4 ssh.github.com | awk '{ print $1 }' | sort -u || true)
[ -n "$ssh_addresses" ] ||
  echo "WARNING: could not resolve ssh.github.com: SSH to GitHub on port 443 is not refused" >&2

# Coreloom UML's API, which gives gh its token: on its port only, so never in the list above.
instance_addresses=$(getent ahostsv4 "$INSTANCE_HOST" | awk '{ print $1 }' | sort -u || true)

ipset swap allowed-hosts-next allowed-hosts
ipset destroy allowed-hosts-next

resolvers=$(awk '$1 == "nameserver" && $2 ~ /^[0-9.]+$/ { print $2 }' /etc/resolv.conf)
{
  echo '*filter'
  echo ':INPUT DROP [0:0]'
  echo ':FORWARD DROP [0:0]'
  echo ':OUTPUT DROP [0:0]'
  echo '-A INPUT -i lo -j ACCEPT'
  echo '-A INPUT -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT'
  echo '-A OUTPUT -o lo -j ACCEPT'
  echo '-A OUTPUT -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT'
  for resolver in $resolvers; do
    echo "-A OUTPUT -d $resolver -p udp --dport 53 -j ACCEPT"
    echo "-A OUTPUT -d $resolver -p tcp --dport 53 -j ACCEPT"
  done
  echo '-A OUTPUT -p tcp --dport 22 -j REJECT --reject-with icmp-admin-prohibited'
  for address in $ssh_addresses; do
    echo "-A OUTPUT -d $address -j REJECT --reject-with icmp-admin-prohibited"
  done
  for address in $instance_addresses; do
    echo "-A OUTPUT -d $address -p tcp --dport $INSTANCE_PORT -j ACCEPT"
  done
  echo '-A OUTPUT -m set --match-set allowed-hosts dst -j ACCEPT'
  echo '-A OUTPUT -j REJECT --reject-with icmp-admin-prohibited'
  echo 'COMMIT'
} | iptables-restore

if [ -e /proc/net/if_inet6 ]; then
  {
    echo '*filter'
    echo ':INPUT DROP [0:0]'
    echo ':FORWARD DROP [0:0]'
    echo ':OUTPUT DROP [0:0]'
    echo '-A INPUT -i lo -j ACCEPT'
    echo '-A OUTPUT -o lo -j ACCEPT'
    echo 'COMMIT'
  } | ip6tables-restore
fi

# Whoever is root can remove the rules: leave the user one root command, this script.
echo "$SANDBOX_USER ALL=(root) NOPASSWD: /usr/bin/bash /usr/local/sbin/init-firewall.sh" >"/etc/sudoers.d/$SANDBOX_USER"
chmod 0440 "/etc/sudoers.d/$SANDBOX_USER"
visudo -cq || fail "the sudo rules are broken"
if runuser -u "$SANDBOX_USER" -- sudo -n true 2>/dev/null; then
  fail "$SANDBOX_USER can still run any command as root, so the firewall can be removed"
fi

if curl -sS -o /dev/null --connect-timeout 5 https://example.com 2>/dev/null; then
  fail "the firewall lets https://example.com through"
fi
for domain in $ALLOWED_DOMAINS; do
  curl -sS -o /dev/null --connect-timeout 10 "https://$domain" ||
    fail "the firewall blocks https://$domain, which it should let through"
  break
done
# The work goes on without Coreloom UML: only gh and pushes to GitHub need it.
if [ -z "$instance_addresses" ]; then
  echo "WARNING: could not resolve $INSTANCE_HOST: gh cannot sign in until this script runs again" >&2
elif ! timeout 5 bash -c "</dev/tcp/$INSTANCE_HOST/$INSTANCE_PORT" 2>/dev/null; then
  echo "WARNING: Coreloom UML does not answer on $INSTANCE_HOST:$INSTANCE_PORT: gh cannot sign in" >&2
fi
echo "Firewall ready: only the listed hosts can be reached."
# coreloom-uml:end
