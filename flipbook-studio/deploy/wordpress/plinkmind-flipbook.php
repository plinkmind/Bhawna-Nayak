<?php
/**
 * Plugin Name: Plinkmind Flipbooks
 * Description: Embed flipbooks from your Plinkmind Flipbook Studio. Paste a flipbook link on its own line, or use [flipbook id="..."].
 * Version: 1.0.0
 */
if (!defined('ABSPATH')) exit;

/* Change this to your studio address. */
define('PLINKMIND_FLIPBOOK_URL', 'https://flipbooks.plinkmind.world');

/* Pasting a flipbook link into the editor embeds it (oEmbed). */
add_action('init', function () {
    wp_oembed_add_provider(trailingslashit(PLINKMIND_FLIPBOOK_URL) . 'f/*', trailingslashit(PLINKMIND_FLIPBOOK_URL) . 'oembed');
    wp_oembed_add_provider(trailingslashit(PLINKMIND_FLIPBOOK_URL) . 'flip-book/*', trailingslashit(PLINKMIND_FLIPBOOK_URL) . 'oembed');
});

/* [flipbook id="abc123" height="600"] */
add_shortcode('flipbook', function ($atts) {
    $a = shortcode_atts(array('id' => '', 'height' => '600'), $atts, 'flipbook');
    $id = preg_replace('/[^A-Za-z0-9_-]/', '', $a['id']);
    if ($id === '') return '';
    $src = esc_url(trailingslashit(PLINKMIND_FLIPBOOK_URL) . 'flip-book/' . $id . '.html');
    $h = max(200, intval($a['height']));
    return '<iframe src="' . $src . '" width="100%" height="' . $h . '" style="border:0;max-width:100%" allow="fullscreen" loading="lazy" title="Flipbook"></iframe>';
});
