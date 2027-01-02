<?php
// Fills a new Pterodactyl panel. install.sh runs it: php setup.php node | php setup.php server
// Values come from the environment, so no password shows in the process list.
use Illuminate\Http\UploadedFile;
use Pterodactyl\Models\{Allocation, Egg, Location, Nest, Node, Server, User};
use Pterodactyl\Services\Allocations\AssignmentService;
use Pterodactyl\Services\Eggs\Sharing\EggImporterService;
use Pterodactyl\Services\Nodes\NodeCreationService;
use Pterodactyl\Services\Servers\ServerCreationService;
use Pterodactyl\Services\Users\UserCreationService;

$panel = getenv('PANEL_DIR') ?: '/var/www/pterodactyl';
require "$panel/vendor/autoload.php";
$app = require "$panel/bootstrap/app.php";
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
$need = fn (string $k) => getenv($k) ?: exit("Missing $k\n");

$admin = User::query()->where('root_admin', true)->first() ?? app(UserCreationService::class)->handle([
    'email' => $need('ADMIN_EMAIL'), 'username' => 'admin', 'name_first' => 'ONYX', 'name_last' => 'Admin',
    'password' => $need('ADMIN_PASSWORD'), 'root_admin' => true,
]);

if ($argv[1] === 'node') {
    $fqdn = $need('NODE_DOMAIN');
    $location = Location::query()->firstOrCreate(['short' => 'vps'], ['long' => 'VPS']);
    $node = Node::query()->where('fqdn', $fqdn)->first() ?? app(NodeCreationService::class)->handle([
        'name' => 'VPS', 'location_id' => $location->id, 'fqdn' => $fqdn, 'scheme' => 'https', 'public' => true, 'behind_proxy' => false,
        'memory' => (int) $need('NODE_MEMORY'), 'memory_overallocate' => 0, 'disk' => (int) $need('NODE_DISK'), 'disk_overallocate' => 0,
        'upload_size' => 100, 'daemonListen' => 8080, 'daemonSFTP' => 2022, 'daemonBase' => '/var/lib/pterodactyl/volumes',
    ]);
    if (!$node->allocations()->exists()) {
        app(AssignmentService::class)->handle($node, ['allocation_ip' => $need('BIND_IP'), 'allocation_alias' => $fqdn, 'allocation_ports' => ['8100-8130']]);
    }
    $nest = Nest::query()->where('name', 'WhatsApp Bots')->first();
    if (!$nest) {
        $nest = app(Pterodactyl\Services\Nests\NestCreationService::class)->handle(['name' => 'WhatsApp Bots', 'description' => 'ONYX MD සහ වෙනත් Node.js bots'], 'onyx@example.com');
    }
    foreach (['ONYX MD' => 'egg-onyx-md.json', 'Node.js Bot' => 'egg-node-bot.json'] as $name => $file) {
        if (Egg::query()->where('nest_id', $nest->id)->where('name', $name)->exists()) continue;
        app(EggImporterService::class)->handle(new UploadedFile(__DIR__ . "/$file", $file, 'application/json', null, true), $nest->id);
    }
    echo $node->id;
} elseif ($argv[1] === 'server') {
    $server = Server::query()->where('name', 'ONYX MD')->first();
    if (!$server) {
        $node = Node::query()->where('fqdn', $need('NODE_DOMAIN'))->firstOrFail();
        $egg = Egg::query()->where('name', 'ONYX MD')->firstOrFail();
        $environment = $egg->variables->pluck('default_value', 'env_variable')->all();
        $environment['PANEL_HOST'] = $node->fqdn;
        $server = app(ServerCreationService::class)->handle([
            'name' => 'ONYX MD', 'description' => '', 'owner_id' => $admin->id, 'egg_id' => $egg->id, 'nest_id' => $egg->nest_id,
            'allocation_id' => Allocation::query()->where('node_id', $node->id)->whereNull('server_id')->orderBy('port')->firstOrFail()->id,
            'memory' => (int) $need('BOT_MEMORY'), 'swap' => 512, 'disk' => (int) $need('BOT_DISK'), 'io' => 500, 'cpu' => 0, 'threads' => null, 'oom_disabled' => false,
            'startup' => $egg->startup, 'image' => array_values($egg->docker_images)[0], 'environment' => $environment,
            'backup_limit' => 2, 'start_on_completion' => false,
        ]);
    }
    echo $server->uuidShort;
}
