#!/usr/bin/env bash
# Prepares a fresh Ubuntu server (26.04 LTS, x86) to run Bidean, as root. It is how the server was set
# up, written down so that a new one can be set up the same way; running it again changes nothing.
#
#   scp infra/server/provision.sh root@HOST: && ssh root@HOST bash provision.sh
#
# Log in with an SSH key first (ssh-copy-id): this turns passwords off for SSH. The root password still
# opens the provider's emergency console. What comes after (the repository, .env, the timers) is in
# docs/deploy.md.
set -euo pipefail

main() {
	[ "$(id -u)" -eq 0 ] || { echo "Run as root." >&2; exit 1; }
	[ -s /root/.ssh/authorized_keys ] || { echo "No SSH key in /root/.ssh/authorized_keys: add one first." >&2; exit 1; }

	echo "== Name and time zone"
	timedatectl set-timezone Europe/Madrid
	hostnamectl set-hostname bidean
	# Keep that name: cloud-init would put the provider's back at the next boot.
	printf "preserve_hostname: true\n" > /etc/cloud/cloud.cfg.d/99-bidean.cfg

	echo "== 2 GB of swap, as a cushion only"
	if ! swapon --show | grep -q /swapfile; then
		fallocate -l 2G /swapfile
		chmod 600 /swapfile
		mkswap -q /swapfile
		swapon /swapfile
	fi
	grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
	printf "vm.swappiness = 10\n" > /etc/sysctl.d/99-bidean.conf
	sysctl -q -p /etc/sysctl.d/99-bidean.conf

	echo "== Security updates on their own, with a reboot at 04:30 when one needs it"
	export DEBIAN_FRONTEND=noninteractive
	apt-get update -qq
	apt-get install -y -qq unattended-upgrades ufw ca-certificates curl git > /dev/null
	cat > /etc/apt/apt.conf.d/20auto-upgrades <<-EOF
		APT::Periodic::Update-Package-Lists "1";
		APT::Periodic::Unattended-Upgrade "1";
	EOF
	cat > /etc/apt/apt.conf.d/52bidean-reboot <<-EOF
		// Reboot at night, only when an update (such as a new kernel) needs it.
		Unattended-Upgrade::Automatic-Reboot "true";
		Unattended-Upgrade::Automatic-Reboot-Time "04:30";
	EOF

	echo "== Docker, from Docker's own repository"
	install -m 0755 -d /etc/apt/keyrings
	curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
	chmod a+r /etc/apt/keyrings/docker.asc
	cat > /etc/apt/sources.list.d/docker.sources <<-EOF
		Types: deb
		URIs: https://download.docker.com/linux/ubuntu
		Suites: $(. /etc/os-release && echo "$VERSION_CODENAME")
		Components: stable
		Signed-By: /etc/apt/keyrings/docker.asc
	EOF
	apt-get update -qq
	apt-get install -y -qq docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin > /dev/null
	mkdir -p /etc/docker
	# The containers' logs go to the journal, and so follow its two weeks (below).
	cat > /etc/docker/daemon.json <<-EOF
		{
		  "log-driver": "journald",
		  "log-opts": { "tag": "{{.Name}}" }
		}
	EOF
	systemctl restart docker

	echo "== Logs: two weeks, then gone"
	# The privacy notes promise it: a visitor's address is only written down when something fails
	# or a request is refused, and such lines go after two weeks. The journal keeps everything, in
	# daily files so that the limit is kept to the day; rsyslog's copies would outlive it.
	mkdir -p /etc/systemd/journald.conf.d
	cat > /etc/systemd/journald.conf.d/00-bidean.conf <<-EOF
		[Journal]
		Storage=persistent
		MaxRetentionSec=2week
		MaxFileSec=1day
	EOF
	systemctl restart systemd-journald
	systemctl disable --now rsyslog.service rsyslog.socket 2> /dev/null || true
	rm -f /var/log/syslog* /var/log/auth.log* /var/log/kern.log* /var/log/ufw.log*

	echo "== Firewall: SSH and the web only"
	ufw default deny incoming > /dev/null
	ufw default allow outgoing > /dev/null
	ufw allow 22/tcp comment "SSH" > /dev/null
	ufw allow 80/tcp comment "HTTP, redirected to HTTPS" > /dev/null
	ufw allow 443/tcp comment "HTTPS" > /dev/null
	ufw allow 443/udp comment "HTTPS over HTTP/3" > /dev/null
	ufw --force enable > /dev/null
	# It blocks without writing down what it blocks.
	ufw logging off > /dev/null
	# Docker's published ports go around ufw: only Caddy publishes any (80 and 443), and Grafana's
	# 3000 only on 127.0.0.1.

	echo "== SSH with keys only"
	# First file read, so it wins over 50-cloud-init.conf, where the provider allows passwords.
	cat > /etc/ssh/sshd_config.d/00-bidean.conf <<-EOF
		# Only keys: no passwords over SSH. The root password still works on the provider's
		# emergency console.
		PasswordAuthentication no
		KbdInteractiveAuthentication no
		PermitRootLogin prohibit-password
	EOF
	sshd -t
	systemctl reload ssh

	echo "Done. Check that a new SSH session opens with your key before closing this one."
}

main "$@"
